const assert = require("node:assert/strict");
const { chmod, mkdir, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { test } = require("node:test");
const { acquire, resolveLink } = require("../app/document");
const { renderMarkdown } = require("../app/lib/markdown");
const { editor, vimString, workspace } = require("./preview-driver");

test("resolves only local Markdown hrefs and decodes URL components once", () => {
  const source = "/project/chapter/source.md";
  for (const [href, file, fragment] of [
    ["a%20b.md", "/project/chapter/a b.md", ""],
    ["a%2520b.md", "/project/chapter/a%20b.md", ""],
    ["a%3Fb.md?ignored=yes#target", "/project/chapter/a?b.md", "target"],
    ["a%23b.md#target", "/project/chapter/a#b.md", "target"],
    ["note.md#target?part", "/project/chapter/note.md", "target?part"],
    [
      "../new.MarkDown#%E6%97%A5%E6%9C%AC%E8%AA%9E!",
      "/project/new.MarkDown",
      "日本語!",
    ],
    ["/other/absolute.MD", "/other/absolute.MD", ""],
    ["C:/outside/absolute.md", "C:\\outside\\absolute.md", ""],
    ["C:\\outside\\absolute.md", "C:\\outside\\absolute.md", ""],
  ]) {
    assert.deepEqual(resolveLink(source, href), { file, fragment }, href);
  }
  for (const href of [
    "#target",
    "//host/x.md",
    "\\\\host\\x.md",
    "file:/x.md",
    "https://host/x.md",
    "x.txt",
  ]) {
    assert.equal(resolveLink(source, href), null, href);
  }
});

test("resolves metacharacters as literal path and fragment data", () => {
  const symbols = ['"', "'", " ", "|", "!", ";", "$()"];
  for (const fileSymbol of symbols) {
    for (const headingSymbol of symbols) {
      const literal = `before${fileSymbol}after`;
      const heading = `heading${headingSymbol}part`;
      const href = `${encodeURIComponent(literal)}.md#${encodeURIComponent(heading)}`;
      assert.deepEqual(resolveLink("/project/source.md", href), {
        file: `/project/${literal}.md`,
        fragment: heading,
      });
    }
  }
});

test(
  "acquires from a real hidden loaded buffer or a regular readable file",
  { timeout: 25000 },
  async (t) => {
    const space = await workspace(t);
    const source = join(space.dir, "source.md");
    const target = join(space.dir, "target.md");
    const unread = join(space.dir, "unread.md");
    const directory = join(space.dir, "directory.md");
    const unreadable = join(space.dir, "unreadable.md");
    await Promise.all([
      writeFile(source, "# source"),
      writeFile(target, "# disk\n"),
      writeFile(unread, "# unread disk"),
      writeFile(unreadable, "# unreadable"),
      mkdir(directory),
    ]);
    const vim = await editor(space, source);
    const nvim = {
      call: async (method, args) =>
        JSON.parse(
          await vim.expression(
            `json_encode(call(${vimString(method)}, ${JSON.stringify(args)}))`,
          ),
        ),
    };
    assert.deepEqual(await acquire(nvim, target), {
      content: ["# disk"],
      bufnr: null,
    });
    await vim.command(`execute 'badd ' . fnameescape(${vimString(unread)})`);
    assert.deepEqual(await acquire(nvim, unread), {
      content: ["# unread disk"],
      bufnr: null,
    });
    assert.equal(await vim.expression(`bufloaded(${vimString(unread)})`), "0");
    await vim.command(`execute 'badd ' . fnameescape(${vimString(target)})`);
    const bufnr = Number(await vim.expression(`bufnr(${vimString(target)})`));
    await vim.command(
      `call bufload(${bufnr}) | call setbufline(${bufnr}, 1, '# unsaved')`,
    );
    assert.deepEqual(await acquire(nvim, target), {
      content: ["# unsaved"],
      bufnr,
    });
    assert.equal(await acquire(nvim, directory), null);
    assert.equal(await acquire(nvim, join(space.dir, "missing.md")), null);
    if (process.getuid() !== 0) {
      await chmod(unreadable, 0);
      assert.equal(await acquire(nvim, unreadable), null);
    }
  },
);

test("registers HTML and Markdown links from rendered output but not from literal markup", () => {
  const links = [];
  const images = [];
  const html = renderMarkdown(
    [
      "[normal](normal.md)",
      "",
      "> [quoted](quoted.MD)",
      "",
      '<a href="raw.markdown" data-mkdp-link="untrusted">HTML</a>',
      "",
      "`[code](code.md)`",
      "",
      "```flowchart",
      '<a href="diagram.md">Not a link</a>',
      "```",
      "",
      '<!-- <a href="comment.md">Not a link</a> -->',
      "",
      "![image](chart.png)",
    ],
    {},
    (href) => String(links.push(href)),
    (src) => `/_mkdp/image/${images.push(src)}`,
  );
  assert.deepEqual(links, ["normal.md", "quoted.MD", "raw.markdown"]);
  assert.deepEqual(images, ["chart.png"]);
  assert.match(html, /data-mkdp-link="3"/);
  assert.doesNotMatch(html, /data-mkdp-link="untrusted"/);
});

for (const matches of [true, false]) {
  test(`acquires a document when a relative loaded name matches=${matches}`, async (t) => {
    const space = await workspace(t);
    const name = "docs/target.md";
    const file = join(space.dir, name);
    const cwd = matches ? space.dir : space.cwd;
    await mkdir(join(cwd, "docs"));
    if (!matches) await mkdir(join(space.dir, "docs"));
    await writeFile(file, "# disk");
    const nvim = {
      async call(method, args) {
        switch (method) {
          case "getbufinfo":
            assert.deepEqual(args, [{ bufloaded: 1 }]);
            return [{ name, bufnr: 7 }];
          case "fnamemodify":
            assert.deepEqual(args, [name, ":p"]);
            return join(cwd, name);
          case "getbufline":
            assert.ok(matches);
            assert.deepEqual(args, [7, 1, "$"]);
            return ["# unsaved"];
          default:
            assert.fail(`Unexpected editor call: ${method}`);
        }
      },
    };
    assert.deepEqual(
      await acquire(nvim, file),
      matches
        ? { content: ["# unsaved"], bufnr: 7 }
        : { content: ["# disk"], bufnr: null },
    );
  });
}
