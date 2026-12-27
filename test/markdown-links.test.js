const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const {
  chmod,
  mkdir,
  readdir,
  readFile,
  rmdir,
  unlink,
  writeFile,
} = require("node:fs/promises");
const { dirname, join } = require("node:path");
const { test } = require("node:test");
const {
  editor,
  firefox,
  until,
  vimString,
  workspace,
} = require("./preview-driver");

const original = "original document marker";
const originalHeading = `# ${original}`;
const timeout = 60000;
const editorState =
  "json_encode([map(getbufinfo(), {_, b -> [b.bufnr, b.name, b.listed, b.loaded]}), bufnr('%'), winlayout()])";

async function preview(t, source, files, prepare = async () => {}) {
  const space = await workspace(t);
  const sourceFile = join(space.dir, "docs", "source.md");
  for (const [name, text] of Object.entries({
    "docs/source.md": source,
    ...files,
  })) {
    const file = join(space.dir, name);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const vim = await editor(space, sourceFile);
  await prepare(vim, space.dir, sourceFile);
  const url = await vim.start();
  const browser = await firefox(space);
  const [{ context }] = await browser.pages();
  await browser.send("browsingContext.navigate", {
    context,
    url,
    wait: "complete",
  });
  await expectBody(browser, context, original);
  return { space, vim, browser, context };
}

async function expectBody(browser, context, marker) {
  return until(`body marker "${marker}"`, async () =>
    (await browser.body(context))?.includes(marker),
  );
}

async function loadFixture(vim, file) {
  const name = vimString(file);
  await vim.command(
    `execute 'badd ' . fnameescape(${name}) | call bufload(bufnr(${name}))`,
  );
  assert.equal(await vim.expression(`bufloaded(${name})`), "1");
}

async function openCommandTab(browser, url) {
  const pages = await browser.pages();
  const { context: launcher } = await browser.send("browsingContext.create", {
    type: "tab",
  });
  const fixture =
    "data:text/html," +
    encodeURIComponent(
      `<a target="_blank" href="${url}">open the command preview</a>`,
    );
  await browser.send("browsingContext.navigate", {
    context: launcher,
    url: fixture,
    wait: "complete",
  });
  await browser.click(launcher, "document.querySelector('a')");
  const opened = await until("a new CommandPage tab", async () =>
    (await browser.pages()).find(
      (page) =>
        page.context !== launcher &&
        !pages.some((previous) => previous.context === page.context),
    ),
  );
  await browser.send("browsingContext.close", { context: launcher });
  return opened.context;
}

function links(browser, context) {
  return browser
    .evaluate(
      context,
      `JSON.stringify(Array.from(
    document.querySelectorAll(".markdown-body a[href]"),
    a => [a.textContent, a.getAttribute("href")]
  ))`,
    )
    .then(JSON.parse);
}

async function openLink(browser, context, label, href, marker) {
  const rendered = (await links(browser, context)).filter(
    ([text]) => text === label,
  );
  assert.deepEqual(rendered, [[label, href]]);
  const before = await browser.pages();
  const sourceUrl = await browser.evaluate(context, "location.href");
  const sourceBody = await browser.body(context);
  await browser.click(
    context,
    `Array.from(document.querySelectorAll(".markdown-body a[href]"))
    .find(a => a.textContent === ${JSON.stringify(label)})`,
  );
  const opened = await until(
    `a separate Firefox tab or window for ${href}`,
    async () => {
      const pages = await browser.pages();
      const fresh = pages.filter(
        (page) => !before.some((old) => old.context === page.context),
      );
      assert.ok(fresh.length <= 1, `${href} opened more than one page`);
      return fresh[0];
    },
  );
  await expectBody(browser, opened.context, marker);
  assert.equal(await browser.evaluate(context, "location.href"), sourceUrl);
  assert.equal(await browser.body(context), sourceBody);
  assert.equal((await browser.pages()).length, before.length + 1);
  return opened.context;
}

test(
  "opens rendered Markdown, quoted, and HTML hrefs in independent pages",
  { timeout },
  async (t) => {
    const hrefs = [
      [
        "normal.txt",
        "target.MD",
        "uppercase md body",
        "[normal.txt](target.MD)",
      ],
      [
        "quoted.txt",
        "target.md",
        "lowercase md body",
        "> [quoted.txt](target.md)",
      ],
      [
        "HTML.txt",
        "target.markdown",
        "lowercase markdown body",
        '<a href="target.markdown">HTML.txt</a>',
      ],
      [
        "mixed.txt",
        "target.MarkDown",
        "mixed case markdown body",
        "[mixed.txt](target.MarkDown)",
      ],
    ];
    const text = hrefs.map((entry) => entry[3]).join("\n\n");
    const { browser, context } = await preview(
      t,
      [originalHeading, text, "[nested source](chapter/source.md)"].join(
        "\n\n",
      ),
      Object.fromEntries([
        ["docs/chapter/source.md", `# nested source marker\n\n${text}`],
        ...hrefs.flatMap(([, href, marker]) => [
          [`docs/${href}`, `# command ${marker}`],
          [`docs/chapter/${href}`, `# independent ${marker}`],
        ]),
      ]),
    );
    for (const [label, href, marker] of hrefs) {
      await openLink(browser, context, label, href, `command ${marker}`);
    }
    const nested = await openLink(
      browser,
      context,
      "nested source",
      "chapter/source.md",
      "nested source marker",
    );
    for (const [label, href, marker] of hrefs) {
      await openLink(browser, nested, label, href, `independent ${marker}`);
    }
  },
);

test(
  "does not open pages for code, comments, or escaped link text",
  { timeout },
  async (t) => {
    const escaped = "\\[escaped](target.md)";
    const specimens = [
      ["inline", "`[inline](target.md)`", "p > code"],
      ["backtick", "```\n[backtick](target.md)\n```", "pre > code"],
      ["tilde", "~~~\n[tilde](target.md)\n~~~", "pre > code"],
      [
        "quoted fence",
        "> ```\n> [quoted fence](target.md)\n> ```",
        "blockquote pre > code",
      ],
      ["open fence", "```\n[open fence](target.md)", "pre > code"],
      ["closed comment", "<!-- [closed comment](target.md) -->", "#sentinel"],
      ["open comment", "<!-- [open comment](target.md)", "#sentinel"],
      ["escaped", escaped, "p"],
    ];
    const { browser, context, vim, space } = await preview(
      t,
      `${originalHeading}\n\n[nested](nested.md)`,
      {
        "docs/target.md": "# must not open",
        "docs/nested.md": "# nested negative document",
      },
    );
    const nested = await openLink(
      browser,
      context,
      "nested",
      "nested.md",
      "nested negative document",
    );
    const initialPages = (await browser.pages()).map((page) => page.context);
    for (const [label, specimen, selector] of specimens) {
      const marker = `sentinel for ${label}`;
      const source = [
        originalHeading,
        "",
        `<div id="sentinel">${marker}</div>`,
        "",
        specimen,
      ];
      const lines = source.join("\n").split("\n").map(vimString).join(", ");
      await vim.command(
        `noautocmd %delete _ | noautocmd call setline(1, [${lines}]) | doautocmd CursorMoved`,
      );
      await writeFile(join(space.dir, "docs", "nested.md"), source.join("\n"));
      assert.equal(await reload(browser, nested), 200);
      for (const page of [context, nested]) {
        await expectBody(browser, page, marker);
        assert.ok(
          !(await links(browser, page)).some(
            ([, href]) => href === "target.md",
          ),
          label,
        );
        const body = await browser.body(page);
        const url = await browser.evaluate(page, "location.href");
        const eventStart = browser.events.length;
        await browser.click(
          page,
          `document.querySelector(${JSON.stringify(`.markdown-body ${selector}`)})`,
        );
        assert.equal(await browser.evaluate(page, "location.href"), url, label);
        assert.equal(await browser.body(page), body, label);
        assert.deepEqual(
          new Set((await browser.pages()).map((page) => page.context)),
          new Set(initialPages),
          label,
        );
        assert.ok(
          !browser.events
            .slice(eventStart)
            .some(
              ({ method, params }) =>
                method === "browsingContext.contextCreated" &&
                params.parent === null,
            ),
          label,
        );
      }
    }
  },
);

test(
  "anchor-only links stay in their tab and non-Markdown local links keep the HTTP 404",
  { timeout },
  async (t) => {
    const links = [
      '<a href="#in-page">jump</a>',
      '<a href="file:///local.md">file URL</a>',
      '<a href="\\\\example.invalid\\share\\local.md">UNC</a>',
      "[text](other.txt)",
      '<h2 id="in-page">in-page target</h2>',
    ].join("\n\n");
    const { browser, context } = await preview(
      t,
      [originalHeading, "[nested](nested.md)", links].join("\n\n"),
      {
        "docs/nested.md": `# nested document body\n\n${links}`,
        "docs/other.txt": "must not be previewed",
      },
    );
    const nested = await openLink(
      browser,
      context,
      "nested",
      "nested.md",
      "nested document body",
    );
    for (const page of [context, nested]) {
      const before = await browser.pages();
      const origin = await browser.evaluate(page, "location.origin");
      const data = JSON.parse(
        await browser.evaluate(
          page,
          `JSON.stringify(Array.from(
      document.querySelectorAll(".markdown-body a[href]"),
      element => [element.textContent, element.hasAttribute("data-mkdp-link")]
    ))`,
        ),
      );
      for (const label of ["jump", "file URL", "UNC", "text"])
        assert.deepEqual(
          data.find((row) => row[0] === label),
          [label, false],
        );
      await browser.click(
        page,
        `document.querySelector('.markdown-body a[href="#in-page"]')`,
      );
      assert.equal(await browser.evaluate(page, "location.hash"), "#in-page");
      assert.deepEqual(
        (await browser.pages()).map((page) => page.context),
        before.map((page) => page.context),
      );
      const start = browser.events.length;
      await browser.click(
        page,
        `document.querySelector('.markdown-body a[href="other.txt"]')`,
      );
      await until("HTTP 404 for the non-Markdown link", () =>
        browser.events
          .slice(start)
          .find(
            ({ method, params }) =>
              method === "network.responseCompleted" &&
              params.context === page &&
              params.response.url.startsWith(`${origin}/`) &&
              params.response.url.endsWith("/other.txt") &&
              params.response.status === 404,
          ),
      );
      assert.equal((await browser.pages()).length, before.length);
    }
  },
);

for (const loaded of [false, true]) {
  test(
    `splits query and fragment before decoding the path${loaded ? " for loaded buffers" : ""}`,
    { timeout },
    async (t) => {
      const cases = [
        [
          "query and fragment",
          "a%3Fb.md?ignored=yes#target",
          "a?b.md",
          "target",
        ],
        [
          "question mark in fragment",
          "note.md#target?part",
          "note.md",
          "target?part",
        ],
        ["encoded hash", "a%23b.md#target", "a#b.md", "target"],
        ["encoded space", "a%20b.md", "a b.md", ""],
        ["encoded question mark", "a%3Fb.md", "a?b.md", ""],
        [
          "plain path with query",
          "note.md?ignored=yes#target",
          "note.md",
          "target",
        ],
      ];
      const heading = (id) => `<h2 id="${id}">${id} destination</h2>`;
      const fixtures = Object.fromEntries(
        cases.map(([, , name]) => [
          `docs/${name}`,
          [
            `# Destination file ${name}`,
            '<div style="height: 2400px"></div>',
            heading("target"),
            '<div style="height: 1600px"></div>',
            heading("target?part"),
            '<div style="height: 1600px"></div>',
          ].join("\n\n"),
        ]),
      );
      const { browser, context } = await preview(
        t,
        [
          originalHeading,
          ...cases.map(([label, href]) => `[${label}](${href})`),
        ].join("\n\n"),
        fixtures,
        async (vim, dir) => {
          if (loaded) {
            for (const name of Object.keys(fixtures))
              await loadFixture(vim, join(dir, name));
          }
        },
      );
      for (const [label, href, name, id] of cases) {
        const target = await openLink(
          browser,
          context,
          label,
          href,
          `Destination file ${name}`,
        );
        if (id) {
          await until(`fragment ${id} in the viewport`, () =>
            browser.evaluate(
              target,
              `(() => {
        const heading = document.getElementById(${JSON.stringify(id)})
        const y = heading?.getBoundingClientRect().top
        return y >= -1 && y < innerHeight
      })()`,
            ),
          );
        }
      }
    },
  );

  test(
    `does not decode an encoded percent sequence twice${loaded ? " for loaded buffers" : ""}`,
    { timeout },
    async (t) => {
      const { browser, context } = await preview(
        t,
        `${originalHeading}\n\n[next](a%2520b.md)`,
        {
          "docs/a%20b.md": "# literal percent filename",
          "docs/a b.md": "# space filename",
        },
        async (vim, dir) => {
          if (loaded) {
            await loadFixture(vim, join(dir, "docs", "a%20b.md"));
            await loadFixture(vim, join(dir, "docs", "a b.md"));
          }
        },
      );
      const target = await openLink(
        browser,
        context,
        "next",
        "a%2520b.md",
        "literal percent filename",
      );
      assert.ok(!(await browser.body(target)).includes("space filename"));
    },
  );
}

test(
  "two clicks keep the original and create two independent tabs",
  { timeout },
  async (t) => {
    const href = "next.md";
    const { browser, context, vim } = await preview(
      t,
      `${originalHeading}\n\n[next](${href})`,
      {
        "docs/next.md": "# target file marker",
      },
    );
    const before = await vim.expression(editorState);
    const first = await openLink(
      browser,
      context,
      "next",
      href,
      "target file marker",
    );
    const second = await openLink(
      browser,
      context,
      "next",
      href,
      "target file marker",
    );
    assert.notEqual(first, second);
    assert.deepEqual(
      new Set((await browser.pages()).map((page) => page.context)),
      new Set([context, first, second]),
    );
    assert.deepEqual(
      JSON.parse(await vim.expression(editorState)),
      JSON.parse(before),
    );
  },
);

async function reload(browser, context) {
  const start = browser.events.length;
  const { navigation } = await browser.send("browsingContext.reload", {
    context,
    wait: "complete",
  });
  return until(
    "the document reload HTTP response",
    () =>
      browser.events
        .slice(start)
        .find(
          ({ method, params }) =>
            method === "network.responseCompleted" &&
            params.context === context &&
            params.navigation === navigation,
        )?.params.response.status,
  );
}

test(
  "uses loaded visible or hidden buffers but leaves unloaded and absent buffers alone",
  { timeout },
  async (t) => {
    const states = [
      ["visible", "unsaved visible body", [1, 1, 1, 1]],
      ["hidden", "unsaved hidden body", [1, 1, 1, 0]],
      ["unread", "disk unread body", [1, 1, 0, 0]],
      ["absent", "disk absent body", [0, 0, 0, 0]],
    ];
    const { space, vim, browser, context } = await preview(
      t,
      [
        originalHeading,
        ...states.map(([name]) => `[${name}](${name}.md)`),
      ].join("\n\n"),
      Object.fromEntries(
        states.map(([name]) => [`docs/${name}.md`, `# disk ${name} body`]),
      ),
    );
    const file = (name) => vimString(join(space.dir, "docs", `${name}.md`));
    await vim.command(`execute 'split ' . fnameescape(${file("visible")})`);
    await vim.command(`execute 'badd ' . fnameescape(${file("hidden")})`);
    await vim.command(`call bufload(bufnr(${file("hidden")}))`);
    await vim.command(`execute 'badd ' . fnameescape(${file("unread")})`);
    for (const name of ["visible", "hidden"]) {
      await vim.command(
        `call setbufline(bufnr(${file(name)}), 1, '# unsaved ${name} body')`,
      );
    }
    for (const [name, marker, expected] of states) {
      const state = await vim.expression(
        `json_encode([
      bufexists(${file(name)}), buflisted(${file(name)}), bufloaded(${file(name)}),
      bufexists(${file(name)}) && bufwinnr(bufnr(${file(name)})) > 0
    ])`.replaceAll("\n", ""),
      );
      assert.deepEqual(JSON.parse(state), expected, name);
      const before = JSON.parse(await vim.expression(editorState));
      await openLink(browser, context, name, `${name}.md`, marker);
      assert.deepEqual(
        JSON.parse(await vim.expression(editorState)),
        before,
        name,
      );
    }
  },
);

test(
  "resolves relative, parent, and absolute paths outside the editor working directory",
  { timeout },
  async (t) => {
    const { space, vim, browser, context } = await preview(
      t,
      [
        originalHeading,
        "[chapter](chapter/one.md)",
        "[parent](../two.md)",
      ].join("\n\n"),
      {
        "docs/chapter/one.md": "# chapter marker\n\n[child](child/two.md)",
        "docs/chapter/child/two.md": "# correct child marker",
        "docs/child/two.md": "# wrong child marker",
        "two.md": "# parent marker",
        "elsewhere/absolute.md": "# absolute marker",
      },
      async (vim, dir) => {
        const href = join(dir, "elsewhere", "absolute.md");
        await vim.command(
          `call append(line('$'), ['', ${vimString(`[absolute](${href})`)}])`,
        );
      },
    );
    const href = join(space.dir, "elsewhere", "absolute.md");
    for (const cwd of [space.cwd, join(space.dir, "elsewhere")]) {
      await vim.command(`execute 'cd ' . fnameescape(${vimString(cwd)})`);
      assert.equal(await vim.expression("getcwd()"), cwd);
      const chapter = await openLink(
        browser,
        context,
        "chapter",
        "chapter/one.md",
        "chapter marker",
      );
      await openLink(
        browser,
        chapter,
        "child",
        "child/two.md",
        "correct child marker",
      );
      await openLink(browser, context, "parent", "../two.md", "parent marker");
      await openLink(browser, context, "absolute", href, "absolute marker");
    }
  },
);

test(
  "reloads edited disk content and retries a 404 in the same tab",
  { timeout },
  async (t) => {
    const { space, browser, context } = await preview(
      t,
      `${originalHeading}\n\n[next](next.md)`,
      {
        "docs/next.md": "# old disk marker",
      },
    );
    const targetFile = join(space.dir, "docs", "next.md");
    const target = await openLink(
      browser,
      context,
      "next",
      "next.md",
      "old disk marker",
    );
    const url = await browser.evaluate(target, "location.href");
    await writeFile(targetFile, "# edited disk marker");
    assert.match(await browser.body(target), /old disk marker/);
    assert.equal(await reload(browser, target), 200);
    await expectBody(browser, target, "edited disk marker");
    for (const failure of ["missing", "unreadable", "directory"]) {
      if (failure === "unreadable") {
        assert.notEqual(process.getuid(), 0);
        await chmod(targetFile, 0);
      } else {
        await unlink(targetFile);
        if (failure === "directory") await mkdir(targetFile);
      }
      assert.equal(await reload(browser, target), 404, failure);
      assert.doesNotMatch(
        await browser.evaluate(target, "document.body.textContent"),
        /disk marker/,
      );
      assert.equal(await browser.evaluate(target, "location.href"), url);
      if (failure === "unreadable") await chmod(targetFile, 0o600);
      if (failure === "directory") await rmdir(targetFile);
      const restored = `restored ${failure} disk marker`;
      await writeFile(targetFile, `# ${restored}`);
      assert.equal(await reload(browser, target), 200);
      await expectBody(browser, target, restored);
      assert.equal(await browser.evaluate(target, "location.href"), url);
    }
    assert.deepEqual(
      new Set((await browser.pages()).map((page) => page.context)),
      new Set([context, target]),
    );
  },
);

for (const trigger of ["automatic update", "reload"]) {
  test(
    `an existing disk tab follows a newly loaded buffer on ${trigger}`,
    { timeout },
    async (t) => {
      const { space, browser, context, vim } = await preview(
        t,
        `${originalHeading}\n\n[next](next.md)`,
        {
          "docs/next.md": "# initial disk marker",
        },
      );
      const target = await openLink(
        browser,
        context,
        "next",
        "next.md",
        "initial disk marker",
      );
      const url = await browser.evaluate(target, "location.href");
      const file = join(space.dir, "docs", "next.md");
      await vim.command(`execute 'edit ' . fnameescape(${vimString(file)})`);
      await vim.command("noautocmd call setline(1, '# unsaved buffer marker')");
      assert.equal(
        await vim.expression("bufloaded(bufnr('%')) && &modified"),
        "1",
      );
      if (trigger === "reload") {
        await unlink(file);
        assert.equal(await reload(browser, target), 200);
      } else {
        await vim.command("doautocmd CursorMoved");
      }
      await expectBody(browser, target, "unsaved buffer marker");
      assert.equal(await browser.evaluate(target, "location.href"), url);
      assert.match(await browser.body(context), /original document marker/);
      assert.equal((await browser.pages()).length, 2);
    },
  );
}

for (const published of [0, 1]) {
  test(
    `HTTP accepts only links associated with a current render when publication is ${published}`,
    { timeout },
    async (t) => {
      const { browser, context, vim, space } = await preview(
        t,
        `${originalHeading}\n\n[shown](../shown.md)\n\n[nested](nested.md)`,
        {
          "shown.md": "# displayed target marker",
          "absolute.md": "# displayed absolute target marker",
          "private.md": "# unpublished target marker",
          "docs/nested.md": "# nested source marker\n\n[other](../other.md)",
          "other.md": "# independent target marker",
        },
        async (vim, dir) => {
          await vim.command(`let g:mkdp_open_to_the_world = ${published}`);
          const href = join(dir, "absolute.md");
          await vim.command(
            `call append(line('$'), ['', ${vimString(`[absolute](${href})`)}])`,
          );
        },
      );
      const origin = await browser.evaluate(context, "location.origin");
      const key = await browser.evaluate(
        context,
        "document.querySelector('a[data-mkdp-link]').dataset.mkdpLink",
      );
      const post = (link, headers) =>
        fetch(`${origin}/_mkdp/open/${link}`, {
          method: "POST",
          headers,
          signal: AbortSignal.timeout(5000),
        });
      const pageHeader = "X-MKDP-Source-Page";
      const sourcePage = (page) =>
        browser.evaluate(
          page,
          "document.querySelector('.markdown-body').dataset.mkdpSourcePage",
        );
      const sourceHeaders = { [pageHeader]: await sourcePage(context) };
      const accepted = await post(key, sourceHeaders);
      assert.equal(accepted.status, 200);
      const target = (await accepted.json()).url;
      const response = await fetch(new URL(target, origin), {
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(response.status, 200);
      await response.text();
      const nested = await openLink(
        browser,
        context,
        "nested",
        "nested.md",
        "nested source marker",
      );
      const beforeMismatch = (await browser.pages()).map(
        (page) => page.context,
      );
      const mismatched = await post(key, {
        [pageHeader]: await sourcePage(nested),
      });
      assert.equal(mismatched.status, 404);
      const refusal = await mismatched.text();
      assert.doesNotMatch(
        refusal,
        /displayed target marker|\/document\/[a-f0-9]{36}/,
      );
      const untrackedPage = await fetch(
        new URL(`/document/${"0".repeat(36)}`, origin),
        { signal: AbortSignal.timeout(5000) },
      );
      assert.equal(untrackedPage.status, 404);
      assert.equal(await untrackedPage.text(), refusal);
      assert.deepEqual(
        (await browser.pages()).map((page) => page.context),
        beforeMismatch,
      );
      await openLink(
        browser,
        nested,
        "other",
        "../other.md",
        "independent target marker",
      );
      await openLink(
        browser,
        context,
        "absolute",
        join(space.dir, "absolute.md"),
        "displayed absolute target marker",
      );
      const [render] = key.split("/");
      for (const rejected of [
        `${"0".repeat(36)}/0`,
        `${render}/999`,
        "private.md",
      ]) {
        const response = await post(rejected, {
          ...sourceHeaders,
          Referer: `${origin}/page/1`,
        });
        assert.ok(response.status >= 400);
        assert.doesNotMatch(await response.text(), /unpublished target marker/);
      }
      await vim.command(
        "noautocmd call setline(3, '[new](../private.md)') | doautocmd CursorMoved",
      );
      await until("updated href", async () =>
        (await links(browser, context)).some(
          ([label, href]) => label === "new" && href === "../private.md",
        ),
      );
      const stale = await post(key, sourceHeaders);
      assert.ok(stale.status >= 400);
      assert.doesNotMatch(await stale.text(), /displayed target marker/);
      const before = (await browser.pages()).map((page) => page.context);
      const originalBody = await browser.body(context);
      await browser.evaluate(
        context,
        `Array.from(document.querySelectorAll("a"))
        .find(a => a.textContent === "new").dataset.mkdpLink = ${JSON.stringify(key)}`,
      );
      await browser.click(
        context,
        `Array.from(document.querySelectorAll("a")).find(a => a.textContent === "new")`,
      );
      await until("an error on the originating page", () =>
        browser.evaluate(
          context,
          "document.querySelector('[role=\"alert\"]')?.textContent",
        ),
      );
      assert.deepEqual(
        (await browser.pages()).map((page) => page.context),
        before,
      );
      assert.equal(await browser.body(context), originalBody);
    },
  );
}

test(
  "first acquisition errors retain the originating tab without opening a new one",
  { timeout },
  async (t) => {
    assert.notEqual(
      process.getuid(),
      0,
      "read permissions must be tested as an unprivileged user",
    );
    const { browser, context } = await preview(
      t,
      [
        originalHeading,
        "[missing](missing.md)",
        "[directory](directory.md)",
        "[unreadable](unreadable.md)",
      ].join("\n\n"),
      {
        "docs/unreadable.md": "# cannot be displayed",
      },
      async (_, dir) => {
        await mkdir(join(dir, "docs", "directory.md"));
        await chmod(join(dir, "docs", "unreadable.md"), 0);
      },
    );
    const before = await browser.pages();
    const body = await browser.body(context);
    const url = await browser.evaluate(context, "location.href");
    for (const label of ["missing", "directory", "unreadable"]) {
      const start = browser.events.length;
      await browser.click(
        context,
        `Array.from(document.querySelectorAll(".markdown-body a"))
      .find(a => a.textContent === ${JSON.stringify(label)})`,
      );
      assert.ok(
        await browser.evaluate(
          context,
          "document.querySelector('[role=\"alert\"]')?.textContent",
        ),
      );
      assert.equal(await browser.body(context), body);
      assert.equal(await browser.evaluate(context, "location.href"), url);
      assert.deepEqual(
        (await browser.pages()).map((page) => page.context),
        before.map((page) => page.context),
      );
      assert.ok(
        !browser.events
          .slice(start)
          .some(
            ({ method, params }) =>
              method === "browsingContext.contextCreated" &&
              params.parent === null,
          ),
      );
    }
  },
);

for (const autoClose of [0, 1]) {
  test(
    `hiding source and target buffers then deleting the target respects auto_close=${autoClose}`,
    { timeout },
    async (t) => {
      const {
        space,
        vim,
        browser,
        context: firstCommand,
      } = await preview(
        t,
        [originalHeading, "[loaded](loaded.md)", "[other](other.md)"].join(
          "\n\n",
        ),
        {
          "docs/loaded.md": "# loaded disk body",
          "docs/other.md": "# other disk body",
        },
        async (vim, dir) => {
          await vim.command(`let g:mkdp_auto_close = ${autoClose}`);
          const file = vimString(join(dir, "docs", "loaded.md"));
          await vim.command(
            `execute 'badd ' . fnameescape(${file}) | call bufload(bufnr(${file}))`,
          );
        },
      );
      const context = await openCommandTab(
        browser,
        await browser.evaluate(firstCommand, "location.href"),
      );
      await expectBody(browser, context, original);
      await browser.send("browsingContext.close", { context: firstCommand });
      const first = await openLink(
        browser,
        context,
        "loaded",
        "loaded.md",
        "loaded disk body",
      );
      const second = await openLink(
        browser,
        context,
        "loaded",
        "loaded.md",
        "loaded disk body",
      );
      const other = await openLink(
        browser,
        context,
        "other",
        "other.md",
        "other disk body",
      );
      const file = vimString(join(space.dir, "docs", "loaded.md"));
      await vim.command(`execute 'split ' . fnameescape(${file})`);
      await vim.command("close");
      assert.match(await browser.body(first), /loaded disk body/);
      assert.match(await browser.body(second), /loaded disk body/);
      await vim.command(
        `execute 'edit ' . fnameescape(${vimString(join(space.dir, "docs", "other.md"))})`,
      );
      if (autoClose) {
        await until(
          "the hidden CommandPage to close",
          async () =>
            !(await browser.pages()).some((page) => page.context === context),
        );
      } else {
        assert.match(await browser.body(context), /original document marker/);
      }
      assert.match(await browser.body(first), /loaded disk body/);
      assert.match(await browser.body(second), /loaded disk body/);
      await vim.command(`execute 'bdelete ' . bufnr(${file})`);
      await until("both tabs for the deleted buffer to close", async () => {
        const pages = await browser.pages();
        return !pages.some(
          (page) => page.context === first || page.context === second,
        );
      });
      assert.match(await browser.body(other), /other disk body/);
    },
  );
}

const queuedBody = "queued old session marker";
const restartedBody = "restarted body marker";

async function observePreviewUpdates(browser) {
  await browser.send("script.addPreloadScript", {
    functionDeclaration: `() => {
      const setTimer = window.setTimeout.bind(window);
      const clearTimer = window.clearTimeout.bind(window);
      window.observePreviewUpdates = (key, marker, hold) => {
        const events = [];
        const timers = new Set();
        let updateBody;
        const record = (type, value) => {
          events.push({ type, value });
          localStorage.setItem(key, JSON.stringify(events));
        };
        window.observePreviewPacket = (packet, deliver) => {
          if (typeof packet !== "string" || !packet.startsWith("42[")) return deliver();
          const [event, data] = JSON.parse(packet.slice(2));
          if (event === "refresh_content") {
            updateBody = data.content;
            const markers = ${JSON.stringify([queuedBody, restartedBody])};
            record(event, markers.find((text) => updateBody.includes(text)) ?? null);
          } else if (event === "close_page") {
            record(event, null);
          }
          try {
            return deliver();
          } finally {
            updateBody = undefined;
          }
        };
        window.setTimeout = (callback, delay, ...args) => {
          if (delay !== 16 || !updateBody?.includes(marker)) {
            return setTimer(callback, delay, ...args);
          }
          const id = setTimer((...values) => {
            timers.delete(id);
            record("fired", id);
            callback(...values);
          }, hold ? 60000 : delay, ...args);
          timers.add(id);
          record("pending", id);
          return id;
        };
        window.clearTimeout = (id) => {
          clearTimer(id);
          if (timers.delete(id)) record("cleared", id);
        };
      };
      window.WebSocket = class extends WebSocket {
        send(data) {
          super.send(data);
          if (data === "5" && new URL(this.url).pathname === "/socket.io/") {
            window.previewWebSocketReady = true;
          }
        }
        get onmessage() {
          return super.onmessage;
        }
        set onmessage(handler) {
          super.onmessage = handler && ((event) => {
            const deliver = () => handler.call(this, event);
            if (window.observePreviewPacket && new URL(this.url).pathname === "/socket.io/") {
              return window.observePreviewPacket(event.data, deliver);
            }
            return deliver();
          });
        }
      };
    }`,
  });
}

async function watchPreviewUpdates(browser, page, key, marker, hold) {
  await until("the preview to switch from polling to WebSocket", () =>
    browser.evaluate(page, "window.previewWebSocketReady === true"),
  );
  await browser.evaluate(
    page,
    `window.observePreviewUpdates(${JSON.stringify(key)}, ${JSON.stringify(marker)}, ${hold})`,
  );
}

async function previewUpdateEvents(browser, observer, key) {
  return JSON.parse(
    await browser.evaluate(
      observer,
      `localStorage.getItem(${JSON.stringify(key)}) ?? "[]"`,
    ),
  );
}

for (const stop of ["MarkdownPreviewStop", "MarkdownPreviewToggle", "qa!"]) {
  test(
    `closes linked tabs including a disk reload 404 through ${stop}`,
    { timeout },
    async (t) => {
      const space = await workspace(t);
      const source = join(space.dir, "source.md");
      const body = `${originalHeading}\n\n[next](next.md)`;
      await writeFile(source, body);
      await writeFile(
        join(space.dir, "next.md"),
        "# linked body\n\n[deeper](deeper.md)",
      );
      const deeperFile = join(space.dir, "deeper.md");
      await writeFile(deeperFile, "# deeper disk page");
      const vim = await editor(space, source);
      const browser = await firefox(space);
      await observePreviewUpdates(browser);
      const start = stop === "MarkdownPreviewToggle" ? stop : "MarkdownPreview";
      const context = await openCommandTab(browser, await vim.start(start));
      await expectBody(browser, context, original);
      const { context: observer } = await browser.send(
        "browsingContext.create",
        {
          type: "tab",
        },
      );
      const origin = await browser.evaluate(context, "location.origin");
      await browser.send("browsingContext.navigate", {
        context: observer,
        url: `${origin}/test-update-observer`,
        wait: "complete",
      });
      const first = await openLink(
        browser,
        context,
        "next",
        "next.md",
        "linked body",
      );
      const second = await openLink(
        browser,
        context,
        "next",
        "next.md",
        "linked body",
      );
      const deeper = await openLink(
        browser,
        first,
        "deeper",
        "deeper.md",
        "deeper disk page",
      );
      assert.equal(
        await vim.expression(`bufexists(${vimString(deeperFile)})`),
        "0",
      );
      const deeperUrl = await browser.evaluate(deeper, "location.href");
      const pageContexts = async () =>
        new Set((await browser.pages()).map((page) => page.context));
      const opened = await pageContexts();
      const oldTabs = new Set([context, first, second, deeper]);
      const otherTabs = [...opened].filter((id) => !oldTabs.has(id));
      const expectMissingDiskPage = async (previousBody) => {
        await unlink(deeperFile);
        assert.equal(await reload(browser, deeper), 404);
        assert.equal(
          await browser.evaluate(deeper, "location.href"),
          deeperUrl,
        );
        assert.ok(
          !(
            await browser.evaluate(deeper, "document.body.textContent")
          ).includes(previousBody),
          `the 404 must not display "${previousBody}"`,
        );
        assert.deepEqual(await pageContexts(), opened);
      };
      await expectMissingDiskPage("deeper disk page");
      await writeFile(deeperFile, "# restored disk page");
      assert.equal(await reload(browser, deeper), 200);
      await expectBody(browser, deeper, "restored disk page");
      assert.equal(await browser.evaluate(deeper, "location.href"), deeperUrl);
      assert.deepEqual(await pageContexts(), opened);
      await expectMissingDiskPage("restored disk page");

      const sendStop = async () => {
        if (stop === "qa!") {
          await vim.quit();
        } else {
          await vim.command(stop);
        }
      };
      const setBody = (marker) =>
        vim.command(
          `noautocmd call setline(1, ${vimString(`# ${marker}`)}) | doautocmd CursorMoved`,
        );
      await watchPreviewUpdates(
        browser,
        context,
        "old-preview",
        queuedBody,
        true,
      );
      await setBody(queuedBody);
      const pending = await until(
        "the old preview update timer to be pending",
        async () => {
          const events = await previewUpdateEvents(
            browser,
            observer,
            "old-preview",
          );
          return events?.find(({ type }) => type === "pending")?.value;
        },
      ).catch(async (error) => {
        t.diagnostic(
          JSON.stringify(
            await previewUpdateEvents(browser, observer, "old-preview"),
          ),
        );
        throw error;
      });
      const oldEvents = () =>
        previewUpdateEvents(browser, observer, "old-preview");
      assert.match(await browser.body(context), /original document marker/);
      const beforeStop = await oldEvents();
      assert.ok(
        beforeStop.some(
          ({ type, value }) =>
            type === "refresh_content" && value === queuedBody,
        ),
      );
      assert.ok(
        !beforeStop.some(
          ({ type, value }) =>
            value === pending && (type === "cleared" || type === "fired"),
        ),
      );
      await sendStop();
      let restarted = null;
      if (stop !== "qa!") {
        assert.equal(
          await vim.expression("exists('#MKDP_PREVIEW_SESSION#CursorMoved')"),
          "0",
        );
        await vim.command(
          `noautocmd call setline(1, ${vimString(originalHeading)})`,
        );
        restarted = await vim.start(start);
      }
      await until(
        "the old command and non-404 linked tabs to close",
        async () =>
          !(await browser.pages()).some((page) =>
            [context, first, second].includes(page.context),
          ),
      );
      await until(
        "the linked tab displaying HTTP 404 to close",
        async () => !(await pageContexts()).has(deeper),
      );
      const stopped = await oldEvents();
      const pendingIndex = stopped.findIndex(
        ({ type, value }) => type === "pending" && value === pending,
      );
      const closeIndex = stopped.findIndex(({ type }) => type === "close_page");
      const clearIndex = stopped.findIndex(
        ({ type, value }) => type === "cleared" && value === pending,
      );
      assert.ok(
        pendingIndex < closeIndex && closeIndex < clearIndex,
        JSON.stringify(stopped),
      );
      assert.ok(!stopped.some(({ type }) => type === "fired"));
      assert.deepEqual(await pageContexts(), new Set(otherTabs));
      if (!restarted) return;
      const reopened = await openCommandTab(browser, restarted);
      await expectBody(browser, reopened, original);
      await watchPreviewUpdates(
        browser,
        reopened,
        "new-preview",
        restartedBody,
        false,
      );
      await setBody(restartedBody);
      await expectBody(browser, reopened, restartedBody);
      assert.doesNotMatch(
        await browser.body(reopened),
        /queued old session marker/,
      );
      const target = await openLink(
        browser,
        reopened,
        "next",
        "next.md",
        "linked body",
      );
      const updated = await previewUpdateEvents(
        browser,
        reopened,
        "new-preview",
      );
      const rendered = updated.filter(({ type }) => type === "fired");
      assert.deepEqual(
        rendered.map(({ value }) => value),
        updated
          .filter(({ type }) => type === "pending")
          .map(({ value }) => value),
      );
      assert.equal(
        rendered.length,
        1,
        "the single new body change must not render twice",
      );
      assert.ok(
        updated.some(
          ({ type, value }) =>
            type === "refresh_content" && value === restartedBody,
        ),
      );
      assert.ok(
        !updated.some(
          ({ type, value }) =>
            type === "close_page" ||
            (type === "refresh_content" && value === queuedBody),
        ),
      );
      assert.deepEqual(await oldEvents(), stopped);
      assert.deepEqual(
        await pageContexts(),
        new Set([...otherTabs, reopened, target]),
      );
      await sendStop();
      await until(
        "both restarted tabs to close",
        async () =>
          !(await browser.pages()).some(
            (page) => page.context === reopened || page.context === target,
          ),
      );
      assert.deepEqual(await pageContexts(), new Set(otherTabs));
      assert.deepEqual(await oldEvents(), stopped);
    },
  );
}

for (const refreshOnEnter of [0, 1]) {
  test(
    `combine only switches command previews when auto refresh is ${refreshOnEnter}`,
    { timeout },
    async (t) => {
      const { space, vim, browser, context } = await preview(
        t,
        `${originalHeading}\n\n[next](next.md)`,
        {
          "docs/next.md": "# independent body",
          "docs/replacement.md": "# replacement command body",
        },
        async (vim) => {
          await vim.command(
            `let g:mkdp_combine_preview = 1 | let g:mkdp_combine_preview_auto_refresh = ${refreshOnEnter}`,
          );
          await vim.command("runtime plugin/mkdp.vim");
        },
      );
      const first = await openLink(
        browser,
        context,
        "next",
        "next.md",
        "independent body",
      );
      const second = await openLink(
        browser,
        context,
        "next",
        "next.md",
        "independent body",
      );
      const urls = await Promise.all(
        [first, second].map((page) => browser.evaluate(page, "location.href")),
      );
      const replacement = vimString(join(space.dir, "docs", "replacement.md"));
      await vim.command(`execute 'edit ' . fnameescape(${replacement})`);
      if (refreshOnEnter)
        await expectBody(browser, context, "replacement command body");
      else
        assert.match(await browser.body(context), /original document marker/);
      await vim.command("MarkdownPreview");
      await expectBody(browser, context, "replacement command body");
      for (const [index, page] of [first, second].entries()) {
        assert.match(await browser.body(page), /independent body/);
        assert.equal(
          await browser.evaluate(page, "location.href"),
          urls[index],
        );
      }
      assert.equal((await browser.pages()).length, 3);
    },
  );
}

for (const origin of ["disk", "loaded"]) {
  test(
    `image requests use the ${origin} document directory unless a path is configured`,
    { timeout },
    async (t) => {
      const svg = (width) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="50"></svg>`;
      const { space, vim, browser, context } = await preview(
        t,
        `${originalHeading}\n\n[next](chapter/next.md)`,
        {
          "docs/chapter/next.md":
            '# next image document\n\n![markdown image](figure.svg)\n\n<img src="figure.svg" alt="HTML image">',
          "docs/figure.svg": svg(17),
          "docs/chapter/figure.svg": svg(31),
          "unrelated/figure.svg": svg(42),
          "custom/figure.svg": svg(73),
        },
        async (vim, dir) => {
          if (origin === "loaded") {
            const file = vimString(join(dir, "docs", "chapter", "next.md"));
            await vim.command(
              `execute 'badd ' . fnameescape(${file}) | call bufload(bufnr(${file}))`,
            );
          }
        },
      );
      const target = await openLink(
        browser,
        context,
        "next",
        "chapter/next.md",
        "next image document",
      );
      const imageWidths = () =>
        browser.evaluate(
          target,
          `JSON.stringify(Array.from(
      document.querySelectorAll(".markdown-body img"), img => img.naturalWidth
    ))`,
        );
      await until(
        "both images from the linked document directory",
        async () => (await imageWidths()) === "[31,31]",
      );
      await vim.command(
        `let g:mkdp_images_path = ${vimString(join(space.dir, "custom"))}`,
      );
      assert.equal(await reload(browser, target), 200);
      await until(
        "both images from the configured directory",
        async () => (await imageWidths()) === "[73,73]",
      );
    },
  );
}

test(
  "absolute external and protocol-relative hrefs keep native browser navigation",
  { timeout },
  async (t) => {
    const hits = [];
    const destination = createServer((req, res) => {
      hits.push(req.url);
      res.end("controlled external destination");
    });
    await new Promise((resolve, reject) => {
      destination.once("error", reject);
      destination.listen(0, "127.0.0.1", resolve);
    });
    t.after(() => new Promise((resolve) => destination.close(resolve)));
    const { port } = destination.address();
    const hrefs = [
      ["external", `http://127.0.0.1:${port}/absolute.md`],
      ["relative protocol", `//127.0.0.1:${port}/relative.md`],
    ];
    const externalLinks = hrefs
      .map(([label, href]) => `<a href="${href}" target="_blank">${label}</a>`)
      .join("\n\n");
    const { browser, context } = await preview(
      t,
      [originalHeading, "[nested](nested.md)", externalLinks].join("\n\n"),
      {
        "docs/nested.md": `# external link source\n\n${externalLinks}`,
      },
    );
    const nested = await openLink(
      browser,
      context,
      "nested",
      "nested.md",
      "external link source",
    );
    const expected = [];
    for (const page of [context, nested]) {
      for (const [label, href] of hrefs) {
        const expectedUrl = href.startsWith("//") ? `http:${href}` : href;
        const before = await browser.pages();
        const source = await browser.evaluate(page, "location.href");
        await browser.click(
          page,
          `Array.from(document.querySelectorAll(".markdown-body a[href]"))
        .find(a => a.textContent === ${JSON.stringify(label)})`,
        );
        const external = await until(
          "the browser to navigate directly to the external server",
          async () =>
            (await browser.pages()).find(
              (tab) =>
                tab.url === expectedUrl &&
                !before.some((old) => old.context === tab.context),
            ),
        );
        assert.equal(await browser.evaluate(page, "location.href"), source);
        await browser.send("browsingContext.close", {
          context: external.context,
        });
        expected.push(new URL(expectedUrl).pathname);
      }
    }
    assert.deepEqual(
      hits.filter((url) => url.endsWith(".md")),
      expected,
    );
  },
);

for (const origin of ["disk", "loaded"]) {
  test(
    `a ${origin} page keeps the configured theme, title, CSS, heading IDs and highlighting`,
    { timeout },
    async (t) => {
      const { browser, context, vim, space } = await preview(
        t,
        `${originalHeading}\n\n[next](next.md)`,
        {
          "docs/next.md":
            "# Render Settings\n\n```js\nconst value = 1;\n```\n\none\ntwo",
          "custom/markdown.css":
            ".markdown-body { --mkdp-markdown-test: markdown-css; }",
          "custom/highlight.css":
            ".markdown-body .hljs { --mkdp-highlight-test: highlight-css; }",
        },
        async (vim, dir) => {
          if (origin === "loaded") {
            const file = vimString(join(dir, "docs", "next.md"));
            await vim.command(
              `execute 'badd ' . fnameescape(${file}) | call bufload(bufnr(${file}))`,
            );
          }
          await vim.command(
            [
              "let g:mkdp_theme = 'dark'",
              "let g:mkdp_page_title = 'Configured ${name}'",
              `let g:mkdp_markdown_css = ${vimString(join(dir, "custom", "markdown.css"))}`,
              `let g:mkdp_highlight_css = ${vimString(join(dir, "custom", "highlight.css"))}`,
              "let g:mkdp_preview_options.mkit.breaks = 1",
            ].join(" | "),
          );
        },
      );
      const target = await openLink(
        browser,
        context,
        "next",
        "next.md",
        "Render Settings",
      );
      const server = await browser.evaluate(target, "location.origin");
      for (const [name, marker] of [
        ["markdown", "markdown-css"],
        ["highlight", "highlight-css"],
      ]) {
        const cssFile = join(space.dir, "custom", `${name}.css`);
        assert.equal(await vim.expression(`g:mkdp_${name}_css`), cssFile);
        assert.ok((await readFile(cssFile, "utf8")).includes(marker));
        assert.equal(
          await vim.expression(`filereadable(g:mkdp_${name}_css)`),
          "1",
        );
        const response = await fetch(`${server}/_static/${name}.css`, {
          signal: AbortSignal.timeout(5000),
        });
        assert.equal(response.status, 200, name);
        const css = await response.text();
        assert.ok(css.includes(marker), `${name}: ${css.slice(0, 120)}`);
      }
      const observed = await until(
        "the configured title, styles and rendered elements",
        () =>
          browser.evaluate(
            target,
            `(() => {
        const body = document.querySelector(".markdown-body")
        const code = body?.querySelector("pre.hljs")
        const theme = document.querySelector("main")?.dataset.theme
        const markdown = body && getComputedStyle(body).getPropertyValue("--mkdp-markdown-test").trim()
        const highlight = code && getComputedStyle(code).getPropertyValue("--mkdp-highlight-test").trim()
        return code && JSON.stringify({
          theme, markdown, highlight, title: document.title,
          heading: !!body.querySelector("h1#render-settings"),
          keyword: code.querySelector(".hljs-keyword")?.textContent,
          breaks: !!body.querySelector("p br")
        })
      })()`,
          ),
      );
      assert.deepEqual(JSON.parse(observed), {
        theme: "dark",
        title: "Configured next",
        markdown: "markdown-css",
        highlight: "highlight-css",
        heading: true,
        keyword: "const",
        breaks: true,
      });
    },
  );
}

for (const origin of ["disk", "loaded"]) {
  test(
    `a ${origin} page follows encoded Japanese heading IDs but still opens a missing heading`,
    { timeout },
    async (t) => {
      const ids = ["日本語", "日本語!", "not-present"];
      const { browser, context } = await preview(
        t,
        [
          originalHeading,
          ...ids.map(
            (id, i) =>
              `<a href="next.md#${encodeURIComponent(id)}">link ${i}</a>`,
          ),
        ].join("\n\n"),
        {
          "docs/next.md": [
            "# destination marker",
            '<div style="height: 2200px"></div>',
            '<h2 id="日本語">name with Japanese characters</h2>',
            '<div style="height: 2200px"></div>',
            '<h2 id="日本語!">name with punctuation</h2>',
            '<div style="height: 1200px"></div>',
          ].join("\n\n"),
        },
        async (vim, dir) => {
          if (origin === "loaded") {
            const file = vimString(join(dir, "docs", "next.md"));
            await vim.command(
              `execute 'badd ' . fnameescape(${file}) | call bufload(bufnr(${file}))`,
            );
          }
        },
      );
      await browser.send("script.addPreloadScript", {
        functionDeclaration: `() => {
          window.headingScrolls = []
          window.positionBeforeRender = scrollY
          const scrollIntoView = Element.prototype.scrollIntoView
          Element.prototype.scrollIntoView = function (...args) {
            if (this.matches('.markdown-body h2')) {
              window.headingScrolls.push({
                id: this.id,
                connected: this.isConnected,
                rendered: document.querySelector('.markdown-body h1')?.textContent.includes('destination marker'),
                position: scrollY
              })
            }
            return scrollIntoView.apply(this, args)
          }
        }`,
      });
      for (const [index, id] of ids.entries()) {
        const target = await openLink(
          browser,
          context,
          `link ${index}`,
          `next.md#${encodeURIComponent(id)}`,
          "destination marker",
        );
        if (id === "not-present") {
          assert.equal(await browser.evaluate(target, "scrollY"), 0);
          assert.equal(
            await browser.evaluate(target, "window.headingScrolls.length"),
            0,
          );
        } else {
          await until(`heading ${id} visible`, () =>
            browser.evaluate(
              target,
              `(() => {
          const y = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top
          return y >= -1 && y < innerHeight
        })()`,
            ),
          );
          assert.equal(
            await browser.evaluate(target, "window.positionBeforeRender"),
            0,
          );
          const scrolls = await browser.evaluate(
            target,
            "JSON.stringify(window.headingScrolls)",
          );
          assert.deepEqual(JSON.parse(scrolls), [
            { id, connected: true, rendered: true, position: 0 },
          ]);
        }
      }
    },
  );
}

for (const matches of [true, false]) {
  test(
    `link acquisition when a relative loaded name matches=${matches}`,
    { timeout },
    async (t) => {
      const { browser, context, vim } = await preview(
        t,
        `${originalHeading}\n\n[relative target](target.md)`,
        {
          "docs/target.md": "# disk target",
          "other/docs/target.md": "# other disk",
        },
        async (vim, dir) => {
          await vim.command(
            `execute 'cd ' . fnameescape(${vimString(matches ? dir : join(dir, "other"))})`,
          );
          await loadFixture(vim, "docs/target.md");
          const bufnr = await vim.expression("bufnr('docs/target.md')");
          assert.equal(
            await vim.expression(`bufname(${bufnr})`),
            "docs/target.md",
          );
          await vim.command(`call setbufline(${bufnr}, 1, '# unsaved target')`);
        },
      );
      const before = await vim.expression(editorState);
      await openLink(
        browser,
        context,
        "relative target",
        "target.md",
        matches ? "unsaved target" : "disk target",
      );
      assert.equal(await vim.expression(editorState), before);
    },
  );
}

for (const scenario of ["disk", "loaded", "updated while drawing"]) {
  test(`Dot fragment navigation: ${scenario}`, { timeout }, async (t) => {
    const href = "next.md#target";
    const { browser, context, vim, space } = await preview(
      t,
      `${originalHeading}\n\n[Dot target](${href})`,
      {
        "docs/next.md": [
          "# Dot destination",
          '<div style="height: 2200px"></div>',
          "```dot\ndigraph { a -> b }\n```",
          '<h2 id="target">Target after Dot</h2>',
          '<div style="height: 1200px"></div>',
        ].join("\n\n"),
      },
      async (vim, dir) => {
        if (scenario !== "disk")
          await loadFixture(vim, join(dir, "docs", "next.md"));
      },
    );
    await browser.send("script.addPreloadScript", {
      functionDeclaration: `() => {
        window.fragmentScrolls = [];
        const scrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (...args) {
          if (this.id === "target") {
            window.fragmentScrolls.push(Boolean(document.querySelector(".dot svg")));
          }
          return scrollIntoView.apply(this, args);
        };
        document.addEventListener("load", ({ target }) => {
          if (!target.src?.endsWith("/viz.js")) return;
          const renderSVGElement = Viz.prototype.renderSVGElement;
          Viz.prototype.renderSVGElement = function (...args) {
            const rendered = renderSVGElement.apply(this, args);
            Viz.prototype.renderSVGElement = renderSVGElement;
            return rendered.then(svg => new Promise(resolve => {
              window.releaseDot = () => resolve(svg);
            }));
          };
        }, true);
      }`,
    });
    const target = await openLink(
      browser,
      context,
      "Dot target",
      href,
      "Dot destination",
    );
    await until("Dot render held before SVG insertion", () =>
      browser.evaluate(target, 'typeof window.releaseDot === "function"'),
    );
    assert.equal(
      await browser.evaluate(target, "window.fragmentScrolls.length"),
      0,
    );
    assert.equal(await browser.evaluate(target, "scrollY"), 0);

    const update = async () => {
      const file = vimString(join(space.dir, "docs", "next.md"));
      await vim.command(
        `execute 'edit ' . fnameescape(${file}) | noautocmd call setline(1, '# Updated Dot destination') | noautocmd call cursor(1, 1) | doautocmd CursorHold`,
      );
      await expectBody(browser, target, "Updated Dot destination");
      await until("updated Dot SVG", () =>
        browser.evaluate(target, 'Boolean(document.querySelector(".dot svg"))'),
      );
      await until("sync scroll returns to the editor cursor", () =>
        browser.evaluate(target, "scrollY === 0"),
      );
    };

    if (scenario === "updated while drawing") {
      await update();
      const position = await browser.evaluate(target, "scrollY");
      await browser.evaluate(target, "window.releaseDot(); void 0");
      assert.equal(
        await browser.evaluate(target, "window.fragmentScrolls.length"),
        0,
      );
      assert.equal(await browser.evaluate(target, "scrollY"), position);
    } else {
      await browser.evaluate(target, "window.releaseDot(); void 0");
      await until("heading visible after Dot SVG insertion", () =>
        browser.evaluate(
          target,
          `(() => {
          const y = document.getElementById("target").getBoundingClientRect().top;
          return y >= -1 && y < innerHeight;
        })()`,
        ),
      );
      assert.equal(
        await browser.evaluate(
          target,
          "JSON.stringify(window.fragmentScrolls)",
        ),
        "[true]",
      );
      if (scenario === "loaded") {
        await update();
        assert.equal(
          await browser.evaluate(target, "window.fragmentScrolls.length"),
          1,
        );
      }
    }
  });
}

test(
  "does not create a browser tab before its document request is allowed to reach the server",
  { timeout },
  async (t) => {
    const { browser, context } = await preview(
      t,
      `${originalHeading}\n\n[next](next.md)`,
      {
        "docs/next.md": "# acquired body marker",
      },
    );
    const origin = await browser.evaluate(context, "location.origin");
    const key = await browser.evaluate(
      context,
      "document.querySelector('a[data-mkdp-link]').dataset.mkdpLink",
    );
    const url = `${origin}/_mkdp/open/${key}`;
    const { intercept } = await browser.send("network.addIntercept", {
      phases: ["beforeRequestSent"],
      urlPatterns: [{ type: "string", pattern: url }],
    });
    const before = await browser.pages();
    const start = browser.events.length;
    const click = browser.click(
      context,
      "document.querySelector('a[data-mkdp-link]')",
    );
    try {
      const request = await until(
        "the intercepted request before acquisition",
        () =>
          browser.events
            .slice(start)
            .find(
              (event) =>
                event.method === "network.beforeRequestSent" &&
                event.params.request.url === url &&
                event.params.isBlocked,
            )?.params.request.request,
      );
      assert.deepEqual(
        (await browser.pages()).map((page) => page.context),
        before.map((page) => page.context),
      );
      assert.ok(
        !browser.events
          .slice(start)
          .some(
            ({ method, params }) =>
              method === "browsingContext.contextCreated" &&
              params.parent === null,
          ),
      );
      await browser.send("network.continueRequest", { request });
      await click;
    } finally {
      await browser.send("network.removeIntercept", { intercept });
      await click;
    }
    const opened = await until("a new tab after acquisition", async () =>
      (await browser.pages()).find(
        (page) => !before.some((old) => old.context === page.context),
      ),
    );
    await expectBody(browser, opened.context, "acquired body marker");
    assert.match(await browser.body(context), /original document marker/);
  },
);

for (const [id, linkFromIndependent, origin, slow, combine, copies] of [
  ["PC-01", true, "hidden", 0, 1, 1],
  ["PC-02", false, "disk", 1, 0, 2],
  ["PC-03", false, "hidden", 1, 1, 2],
  ["PC-04", false, "unread", 0, 0, 1],
  ["PC-05", true, "disk", 1, 1, 1],
  ["PC-06", true, "visible", 1, 0, 2],
  ["PC-07", false, "visible", 0, 1, 1],
  ["PC-08", false, "hidden", 0, 0, 2],
  ["PC-09", false, "disk", 0, 0, 2],
  ["PC-10", true, "unread", 1, 1, 2],
]) {
  test(
    `${id}: selected document source updates only its existing tabs`,
    { timeout },
    async (t) => {
      const { space, vim, browser, context } = await preview(
        t,
        [
          originalHeading,
          "[source](chapter/source.md)",
          "[target](chapter/target.md)",
          "[watch](watch.md)",
        ].join("\n\n"),
        {
          "docs/chapter/source.md": "# nested source\n\n[target](target.md)",
          "docs/chapter/target.md": "# disk target",
          "docs/watch.md": "# unrelated watch document",
        },
        (vim) =>
          vim.command(
            `let g:mkdp_refresh_slow = ${slow} | let g:mkdp_combine_preview = ${combine}`,
          ),
      );
      const targetPath = join(space.dir, "docs", "chapter", "target.md");
      const file = vimString(targetPath);
      const loaded = origin === "hidden" || origin === "visible";
      if (origin === "visible") {
        await vim.command(`execute 'split ' . fnameescape(${file})`);
      } else if (origin !== "disk") {
        await vim.command(`execute 'badd ' . fnameescape(${file})`);
        if (loaded) await vim.command(`call bufload(bufnr(${file}))`);
      }
      const b = Number(await vim.expression(`bufnr(${file})`));
      if (loaded)
        await vim.command(`call setbufline(${b}, 1, '# unsaved target')`);
      assert.equal(
        await vim.expression(`bufloaded(${file})`),
        loaded ? "1" : "0",
      );
      assert.equal(
        await vim.expression(`buflisted(${file})`),
        origin === "disk" ? "0" : "1",
      );
      assert.equal(
        await vim.expression(`bufexists(${file}) && bufwinnr(${b}) > 0`),
        origin === "visible" ? "1" : "0",
      );
      const watch = await openLink(
        browser,
        context,
        "watch",
        "watch.md",
        "unrelated watch document",
      );
      const from = linkFromIndependent
        ? await openLink(
            browser,
            context,
            "source",
            "chapter/source.md",
            "nested source",
          )
        : context;
      const targets = [];
      const initial = loaded ? "unsaved target" : "disk target";
      for (let i = 0; i < copies; i++) {
        targets.push(
          await openLink(
            browser,
            from,
            "target",
            linkFromIndependent ? "target.md" : "chapter/target.md",
            initial,
          ),
        );
      }
      const pages = (await browser.pages()).map((page) => page.context);
      const event = slow ? "InsertLeave" : "CursorMoved";
      if (loaded) {
        if (origin === "hidden") {
          await vim.command(`execute 'split ' . fnameescape(${file})`);
          await vim.command("close");
          assert.equal(await vim.expression(`bufwinnr(${b})`), "-1");
          assert.deepEqual(
            (await browser.pages()).map((page) => page.context),
            pages,
          );
        }
        await vim.command(
          `noautocmd call setbufline(${b}, 1, '# updated buffer target')`,
        );
        await vim.command(
          `lua vim.api.nvim_buf_call(${b}, function() vim.cmd('doautocmd ${event}') end)`,
        );
        for (const target of targets)
          await expectBody(browser, target, "updated buffer target");
      } else {
        await writeFile(targetPath, "# edited disk target");
        await vim.command(`doautocmd ${event}`);
        for (const target of targets) {
          assert.match(await browser.body(target), /disk target/);
          assert.doesNotMatch(await browser.body(target), /edited disk target/);
          assert.equal(await reload(browser, target), 200);
          await expectBody(browser, target, "edited disk target");
        }
      }
      assert.match(await browser.body(watch), /unrelated watch document/);
      assert.deepEqual(
        new Set((await browser.pages()).map((page) => page.context)),
        new Set(pages),
      );
    },
  );
}

for (const slow of [0, 1]) {
  test(
    `refresh_slow=${slow} updates only the selected document through its configured events`,
    { timeout },
    async (t) => {
      const { space, vim, browser, context } = await preview(
        t,
        [originalHeading, "[target](target.md)", "[watch](watch.md)"].join(
          "\n\n",
        ),
        {
          "docs/target.md": "# initial update marker",
          "docs/watch.md": "# unchanged watch marker",
        },
        async (vim, dir) => {
          await vim.command(`let g:mkdp_refresh_slow = ${slow}`);
          const file = vimString(join(dir, "docs", "target.md"));
          await vim.command(
            `execute 'badd ' . fnameescape(${file}) | call bufload(bufnr(${file}))`,
          );
        },
      );
      const first = await openLink(
        browser,
        context,
        "target",
        "target.md",
        "initial update marker",
      );
      const second = await openLink(
        browser,
        context,
        "target",
        "target.md",
        "initial update marker",
      );
      const watch = await openLink(
        browser,
        context,
        "watch",
        "watch.md",
        "unchanged watch marker",
      );
      const file = vimString(join(space.dir, "docs", "target.md"));
      await vim.command(`execute 'edit ' . fnameescape(${file})`);
      const command = await openCommandTab(browser, await vim.start());
      await expectBody(browser, command, "initial update marker");
      const positive = slow
        ? ["CursorHold", "BufWrite", "InsertLeave"]
        : ["CursorHold", "CursorHoldI", "CursorMoved", "CursorMovedI"];
      const negative = slow
        ? ["CursorHoldI", "CursorMoved", "CursorMovedI"]
        : ["BufWrite", "InsertLeave"];
      for (const event of positive) {
        const marker = `body updated by ${event}`;
        await vim.command(
          `noautocmd call setline(1, '# ${marker}') | doautocmd ${event}`,
        );
        for (const page of [first, second, command])
          await expectBody(browser, page, marker);
        assert.match(await browser.body(watch), /unchanged watch marker/);
      }
      const latest = `body updated by ${positive[positive.length - 1]}`;
      await vim.command(`set eventignore=${positive.join(",")}`);
      for (const event of negative) {
        const handlers = await vim.command(
          `autocmd MKDP_PREVIEW_SESSION ${event}`,
        );
        assert.doesNotMatch(handlers, /mkdp#rpc#preview_refresh/);
        await vim.command(
          `noautocmd call setline(1, '# not displayed on ${event}') | doautocmd ${event}`,
        );
        for (const page of [first, second, command]) {
          assert.ok((await browser.body(page)).includes(latest), event);
        }
        assert.match(await browser.body(watch), /unchanged watch marker/);
      }
    },
  );
}

for (const origin of ["disk", "loaded"]) {
  test(
    `opens and reloads a ${origin} document with literal filename and fragment punctuation`,
    { timeout },
    async (t) => {
      const filename = `file "'|!;$(literal).md`;
      const fragment = "Section|mkdp-fragment";
      const href = `${encodeURIComponent(filename).replace(
        /['!()]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
      )}#${encodeURIComponent(fragment)}`;
      const { space, browser, context } = await preview(
        t,
        [originalHeading, `<a href="${href}">distinct label</a>`].join("\n\n"),
        {
          [`docs/${filename}`]: `# punctuation destination\n\n<div style="height: 2600px"></div>\n\n<h2 id="${fragment}">expected heading</h2>\n\n<div style="height: 1200px"></div>`,
        },
        async (vim, dir) => {
          if (origin === "loaded") {
            const file = vimString(join(dir, "docs", filename));
            await vim.command(
              `execute 'badd ' . fnameescape(${file}) | call bufload(bufnr(${file}))`,
            );
          }
        },
      );
      const file = join(space.dir, "docs", filename);
      const before = await readFile(file, "utf8");
      const names = await readdir(join(space.dir, "docs"));
      const page = await openLink(
        browser,
        context,
        "distinct label",
        href,
        "punctuation destination",
      );
      for (let attempt = 0; attempt < 2; attempt++) {
        await until("punctuated heading in the viewport", () =>
          browser.evaluate(
            page,
            `(() => {
        const y = document.getElementById(${JSON.stringify(fragment)})?.getBoundingClientRect().top
        return y >= -1 && y < innerHeight
      })()`,
          ),
        );
        if (attempt === 0) assert.equal(await reload(browser, page), 200);
      }
      assert.equal((await browser.pages()).length, 2);
      assert.match(await browser.body(context), /original document marker/);
      assert.equal(await readFile(file, "utf8"), before);
      assert.deepEqual(await readdir(join(space.dir, "docs")), names);
    },
  );
}

for (const startsLoaded of [true, false]) {
  test(
    `${startsLoaded ? "Loaded" : "Disk-to-Loaded"} updates after the first fragment jump use the same scroll modes as a CommandPage`,
    { timeout },
    async (t) => {
      const lines = ["# content before updates"];
      for (let i = 0; i < 180; i++) lines.push("", `Paragraph ${i}`);
      lines.push(
        "",
        '<h2 id="initial">initial scroll destination</h2>',
        "",
        '<div style="height: 1600px"></div>',
      );
      const { space, vim, browser, context } = await preview(
        t,
        `${originalHeading}\n\n[next](next.md#initial)`,
        {
          "docs/next.md": lines.join("\n"),
        },
        async (vim, dir) => {
          if (startsLoaded)
            await loadFixture(vim, join(dir, "docs", "next.md"));
        },
      );
      const file = vimString(join(space.dir, "docs", "next.md"));
      assert.equal(
        await vim.expression(`bufloaded(${file})`),
        startsLoaded ? "1" : "0",
      );
      const page = await openLink(
        browser,
        context,
        "next",
        "next.md#initial",
        "content before updates",
      );
      await until("the initial fragment to enter the viewport", () =>
        browser.evaluate(page, "scrollY > 1500"),
      );
      const initial = await browser.evaluate(page, "scrollY");
      const originalUrl = await browser.evaluate(page, "location.href");
      await vim.command(`execute 'edit ' . fnameescape(${file})`);
      let comparison = vim;
      if (process.env.MKDP_BASELINE_ROOT) {
        const baselineSpace = await workspace(t);
        const baselineFile = join(baselineSpace.dir, "next.md");
        await writeFile(baselineFile, lines.join("\n"));
        comparison = await editor(
          baselineSpace,
          baselineFile,
          process.env.MKDP_BASELINE_ROOT,
        );
      }
      const command = await openCommandTab(browser, await comparison.start());
      await expectBody(browser, command, "content before updates");
      for (const ed of new Set([vim, comparison])) {
        await ed.command(
          "set eventignore=CursorMoved,CursorMovedI,CursorHoldI",
        );
      }

      for (const [index, mode] of [
        "middle",
        "top",
        "relative",
        "disabled",
      ].entries()) {
        const marker = `body after ${mode} update`;
        const disabled = mode === "disabled";
        const prior = await browser.evaluate(page, "scrollY");
        const comparisonPrior = await browser.evaluate(command, "scrollY");
        const update = [
          `let g:mkdp_preview_options.disable_sync_scroll = ${Number(disabled)}`,
          `let g:mkdp_preview_options.sync_scroll_type = '${disabled ? "relative" : mode}'`,
          `noautocmd call cursor(${65 + index * 30}, 1)`,
          `noautocmd call setline(1, '# ${marker}')`,
          "doautocmd CursorHold",
        ].join(" | ");
        for (const ed of new Set([vim, comparison])) await ed.command(update);
        await expectBody(browser, command, marker);
        await expectBody(browser, page, marker);
        assert.equal(
          await browser.evaluate(page, "location.href"),
          originalUrl,
        );
        if (disabled) {
          assert.ok(
            Math.abs((await browser.evaluate(page, "scrollY")) - prior) < 5,
          );
          assert.ok(
            Math.abs(
              (await browser.evaluate(command, "scrollY")) - comparisonPrior,
            ) < 5,
          );
        } else {
          let actual;
          let baseline;
          try {
            await until(
              `${mode} scrolling to agree with the command preview`,
              async () => {
                await browser.send("browsingContext.activate", {
                  context: command,
                });
                baseline = await browser.evaluate(command, "scrollY");
                await browser.send("browsingContext.activate", {
                  context: page,
                });
                actual = await browser.evaluate(page, "scrollY");
                return (
                  actual > 0 &&
                  Math.abs(actual - initial) > 100 &&
                  Math.abs(actual - baseline) < 5
                );
              },
            );
          } catch (error) {
            throw new Error(
              `${mode}: linked=${actual}, command=${baseline}, initial=${initial}, prior=${prior}`,
              { cause: error },
            );
          }
        }
      }
    },
  );
}
