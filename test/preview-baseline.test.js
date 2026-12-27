const assert = require("node:assert/strict");
const { mkdir, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { test } = require("node:test");
const {
  editor,
  firefox,
  until,
  vimString,
  workspace,
} = require("./preview-driver");

const baseline = process.env.MKDP_BASELINE_ROOT;
const document =
  "# Comparison heading\n\n```js\nconst value = 1;\n```\n\none\ntwo";

for (const configured of [false, true]) {
  test(
    `rendered settings match the baseline for Loaded and Disk (configured=${configured})`,
    {
      skip:
        !baseline &&
        "MKDP_BASELINE_ROOT must point to the extracted baseline revision",
      timeout: 60000,
    },
    async (t) => {
      const before = await workspace(t);
      const after = await workspace(t);
      const source = join(after.dir, "source.md");
      const loaded = join(after.dir, "loaded", "target.md");
      const disk = join(after.dir, "disk", "target.md");
      const oldFile = join(before.dir, "target.md");
      await mkdir(join(after.dir, "loaded"));
      await mkdir(join(after.dir, "disk"));
      await Promise.all([
        writeFile(
          source,
          "# Source\n\n[Loaded](loaded/target.md)\n\n[Disk](disk/target.md)",
        ),
        ...[loaded, disk, oldFile].map((file) => writeFile(file, document)),
      ]);
      const old = await editor(before, oldFile, baseline);
      const current = await editor(after, source);
      const filename = vimString(loaded);
      await current.command(
        `execute 'badd ' . fnameescape(${filename}) | call bufload(bufnr(${filename}))`,
      );
      assert.equal(await current.expression(`bufloaded(${filename})`), "1");
      assert.equal(
        await current.expression(`bufexists(${vimString(disk)})`),
        "0",
      );
      if (configured) {
        for (const [vim, space] of [
          [old, before],
          [current, after],
        ]) {
          const markdown = join(space.dir, "markdown.css");
          const highlight = join(space.dir, "highlight.css");
          await writeFile(
            markdown,
            ".markdown-body h1 { color: rgb(32, 48, 64) }",
          );
          await writeFile(
            highlight,
            ".hljs-keyword { color: rgb(80, 96, 112) }",
          );
          await vim.command(
            [
              "let g:mkdp_theme = 'dark'",
              "let g:mkdp_page_title = 'Comparison ${name}'",
              "let g:mkdp_preview_options.mkit.breaks = 1",
              `let g:mkdp_markdown_css = ${vimString(markdown)}`,
              `let g:mkdp_highlight_css = ${vimString(highlight)}`,
            ].join(" | "),
          );
        }
      }
      const browser = await firefox(after);
      const [{ context: oldTab }] = await browser.pages();
      const { context: currentTab } = await browser.send(
        "browsingContext.create",
        { type: "tab" },
      );
      await browser.send("browsingContext.navigate", {
        context: oldTab,
        url: await old.start(),
        wait: "complete",
      });
      await browser.send("browsingContext.navigate", {
        context: currentTab,
        url: await current.start(),
        wait: "complete",
      });
      const snapshot = (context) =>
        until("rendered heading, code and styles", async () => {
          const value = await browser.evaluate(
            context,
            `(() => {
        const main = document.querySelector("main")
        const heading = document.querySelector(".markdown-body h1")
        const keyword = document.querySelector(".hljs-keyword")
        if (!main || !heading || !keyword) return null
        return JSON.stringify({
          darkTheme: main.dataset.theme === "dark", title: document.title, heading: heading.id,
          headingColor: getComputedStyle(heading).color, keyword: keyword.textContent,
          keywordColor: getComputedStyle(keyword).color,
          code: keyword.closest("code").textContent,
          breaks: document.querySelectorAll(".markdown-body p br").length
        })
      })()`,
          );
          return value && JSON.parse(value);
        });
      const expected = await snapshot(oldTab);
      assert.equal(expected.breaks, Number(configured));
      assert.equal(expected.darkTheme, configured);
      assert.equal(expected.heading, "comparison-heading");
      if (configured) {
        assert.equal(expected.headingColor, "rgb(32, 48, 64)");
        assert.equal(expected.keywordColor, "rgb(80, 96, 112)");
      }
      for (const href of ["loaded/target.md", "disk/target.md"]) {
        const selector = JSON.stringify(`a[href="${href}"]`);
        await until(`rendered link ${href}`, () =>
          browser.evaluate(
            currentTab,
            `Boolean(document.querySelector(${selector}))`,
          ),
        );
        const existing = new Set(
          (await browser.pages()).map((page) => page.context),
        );
        await browser.click(
          currentTab,
          `document.querySelector(${JSON.stringify(`a[href="${href}"]`)})`,
        );
        const opened = await until("a separate document tab", async () =>
          (await browser.pages()).find((page) => !existing.has(page.context)),
        );
        const actual = await snapshot(opened.context);
        assert.deepEqual(actual, expected, href);
        t.diagnostic(`${href}: ${JSON.stringify(actual)}`);
      }
    },
  );
}
