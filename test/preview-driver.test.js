const assert = require("node:assert/strict");
const { writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { test } = require("node:test");
const { editor, firefox, until, workspace } = require("./preview-driver");

test(
  "drives isolated Neovim and observes a real Firefox popup",
  { timeout: 25000 },
  async (t) => {
    const space = await workspace(t);
    const source = join(space.dir, "editor.md");
    await writeFile(source, "driver editor marker\n");
    const vim = await editor(space, source);
    assert.equal(await vim.expression("getline(1)"), "driver editor marker");
    assert.equal(await vim.expression("exists(':MarkdownPreview')"), "2");

    const browser = await firefox(space);
    const [{ context }] = await browser.pages();
    const url =
      "data:text/html," +
      encodeURIComponent(
        `<button onclick="if (event.isTrusted) window.open('about:blank', '_blank')">open</button>`,
      );
    await browser.send("browsingContext.navigate", {
      context,
      url,
      wait: "complete",
    });
    await browser.click(context, 'document.querySelector("button")');
    const pages = await until(
      "a second top-level Firefox context",
      async () => {
        const pages = await browser.pages();
        return pages.length === 2 && pages;
      },
    );
    assert.ok(
      pages.some((page) => page.context === context && page.url === url),
    );
    assert.ok(
      browser.events.some(
        ({ method, params }) =>
          method === "browsingContext.contextCreated" &&
          params.parent === null &&
          pages.some(
            (page) =>
              page.context !== context && page.context === params.context,
          ),
      ),
    );
  },
);
