const assert = require("node:assert/strict");
const { mkdir, readFile, writeFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const { networkInterfaces } = require("node:os");
const { join } = require("node:path");
const { test } = require("node:test");
const { pathToFileURL } = require("node:url");
const {
  editor,
  firefox,
  until,
  vimString,
  workspace,
} = require("./preview-driver");

for (const [name, browser, host, echo] of [
  ["default browser", "xdg-open", "localhost", 0],
  ["explicit browser", "preview-fixture-browser", "127.0.0.1", 1],
]) {
  test(
    `command preview preserves ${name}, URL host and echo settings`,
    { timeout: 25000 },
    async (t) => {
      const space = await workspace(t);
      const file = join(space.dir, "source.md");
      const bin = join(space.dir, "bin");
      await mkdir(bin);
      await writeFile(file, "# browser settings");
      for (const program of ["xdg-open", "preview-fixture-browser"]) {
        await writeFile(
          join(bin, program),
          [
            "#!/bin/sh",
            `printf '%s\\n' '${program}' "$@" > "$(dirname "$0")/observed"`,
          ].join("\n"),
          { mode: 0o700 },
        );
      }
      space.env.PATH = `${bin}:${space.env.PATH}`;
      const vim = await editor(space, file);
      await vim.command(
        [
          "let g:mkdp_browserfunc = ''",
          `let g:mkdp_browser = '${name === "default browser" ? "" : browser}'`,
          `let g:mkdp_open_ip = '${host === "localhost" ? "" : host}'`,
          `let g:mkdp_echo_preview_url = ${echo}`,
        ].join(" | "),
      );
      await vim.command("MarkdownPreview");
      const result = await until(
        "the configured browser process to receive the URL",
        async () => {
          try {
            const args = (await readFile(join(bin, "observed"), "utf8"))
              .trimEnd()
              .split("\n");
            return args.length === 2 && args;
          } catch (error) {
            if (error.code === "ENOENT") return false;
            throw error;
          }
        },
      );
      const [actualBrowser, address] = result;
      assert.equal(actualBrowser, browser);
      const url = new URL(address);
      assert.equal(url.hostname, host);
      assert.equal(url.pathname, `/page/${await vim.expression("bufnr('%')")}`);
      const response = await fetch(
        `http://127.0.0.1:${url.port}${url.pathname}`,
        { signal: AbortSignal.timeout(5000) },
      );
      assert.equal(response.status, 200);
      await response.text();
      if (echo) {
        await until("echoed command preview URL", async () =>
          (await vim.command("messages")).includes(address),
        );
      } else {
        assert.ok(!(await vim.command("messages")).includes(address));
      }
    },
  );
}

for (const published of [0, 1]) {
  for (const explicit of [false, true]) {
    test(
      `browserfunc receives a working URL with publication=${published}, explicit host=${explicit}`,
      { timeout: 45000 },
      async (t) => {
        const space = await workspace(t);
        const file = join(space.dir, "source.md");
        await writeFile(file, "# browserfunc destination");
        const host = explicit ? "127.0.0.1" : "";
        const vim = await editor(space, file);
        await vim.command(
          `let g:mkdp_open_to_the_world = ${published} | let g:mkdp_open_ip = '${host}'`,
        );
        const address = await vim.start();
        const url = new URL(address);
        const publishedHost = () =>
          Object.values(networkInterfaces())
            .flat()
            .find((entry) => entry.family === "IPv4" && !entry.internal)
            ?.address;
        assert.equal(
          url.hostname,
          host || (published ? publishedHost() : "localhost"),
        );
        assert.equal(
          url.pathname,
          `/page/${await vim.expression("bufnr('%')")}`,
        );
        const browser = await firefox(space);
        const [{ context }] = await browser.pages();
        await browser.send("browsingContext.navigate", {
          context,
          url: address,
          wait: "complete",
        });
        await until(
          "the callback destination to display the document",
          async () =>
            (await browser.body(context))?.includes("browserfunc destination"),
        );
      },
    );
  }
}

for (const autoClose of [0, 1]) {
  test(
    `CommandPage displays, updates and closes with auto_close=${autoClose}`,
    { timeout: 45000 },
    async (t) => {
      const space = await workspace(t);
      const file = join(space.dir, "source.md");
      const other = join(space.dir, "other.md");
      await writeFile(file, "# command fixture\n\n```js\nconst x = 1;\n```");
      await writeFile(other, "# other buffer");
      const vim = await editor(space, file);
      await vim.command(`let g:mkdp_auto_close = ${autoClose}`);
      const browser = await firefox(space);
      const [{ context: launcher }] = await browser.pages();
      async function open(command) {
        const url = await vim.start(command);
        const html = encodeURIComponent(
          `<a href="${url}" target="_blank">open</a>`,
        );
        await browser.send("browsingContext.navigate", {
          context: launcher,
          url: `data:text/html,${html}`,
          wait: "complete",
        });
        await browser.click(launcher, "document.querySelector('a')");
        return until("rendered command preview", async () => {
          const page = (await browser.pages()).find(
            (page) => page.context !== launcher && page.url.startsWith("http:"),
          );
          return (
            page &&
            (await browser.body(page.context))?.includes("command fixture") &&
            page.context
          );
        });
      }
      const first = await open("MarkdownPreview");
      assert.equal(
        await browser.evaluate(first, 'document.querySelector("h1").id'),
        "command-fixture",
      );
      assert.equal(
        await browser.evaluate(
          first,
          'document.querySelector(".hljs-keyword").textContent',
        ),
        "const",
      );
      await vim.command(
        "noautocmd call setline(1, '# updated command fixture') | doautocmd CursorMoved",
      );
      await until("updated command body", async () =>
        (await browser.body(first))?.includes("updated command fixture"),
      );
      await vim.command(`execute 'edit ' . fnameescape(${vimString(other)})`);
      const closed = async (context) =>
        !(await browser.pages()).some((page) => page.context === context);
      if (autoClose) {
        await until("the hidden command page to close", () => closed(first));
      } else {
        assert.match(await browser.body(first), /updated command fixture/);
      }
      await vim.command(`execute 'buffer ' . bufnr(${vimString(file)})`);
      await vim.command("MarkdownPreviewStop");
      await until("Stop to close the command page", () => closed(first));
      const second = await open("MarkdownPreviewToggle");
      await vim.command("MarkdownPreviewToggle");
      await until("Toggle to close the command page", () => closed(second));
    },
  );
}

for (const pageKind of process.env.MKDP_TEST_PLUGIN_ROOT
  ? ["CommandPage"]
  : ["CommandPage", "IndependentPage"]) {
  test(
    `${pageKind} leaves file URLs and UNC-style links to Firefox`,
    { timeout: 45000 },
    async (t) => {
      const space = await workspace(t);
      const file = join(space.dir, "source.md");
      const local = join(space.dir, "local.md");
      const paths = [];
      const endpoint = createServer((req, res) => {
        paths.push(req.url);
        res.end("controlled UNC destination");
      });
      await new Promise((resolve, reject) => {
        endpoint.once("error", reject);
        endpoint.listen(0, "127.0.0.1", resolve);
      });
      t.after(() => new Promise((resolve) => endpoint.close(resolve)));
      const host = `127.0.0.1:${endpoint.address().port}`;
      await writeFile(
        file,
        [
          "# command fixture",
          "[nested](local.md)",
          `<a href="${pathToFileURL(local)}">local file</a>`,
          `<a href="\\\\${host}\\share\\local.md">UNC</a>`,
        ].join("\n\n"),
      );
      await writeFile(
        local,
        [
          "# linked fixture",
          `<a href="${pathToFileURL(local)}">local file</a>`,
          `<a href="\\\\${host}\\share\\local.md">UNC</a>`,
        ].join("\n\n"),
      );
      const vim = await editor(space, file);
      const browser = await firefox(space);
      const [{ context: command }] = await browser.pages();
      await browser.send("browsingContext.navigate", {
        context: command,
        url: await vim.start(),
        wait: "complete",
      });
      await until("rendered source links", async () =>
        (await browser.body(command))?.includes("local file"),
      );
      let context = command;
      if (pageKind === "IndependentPage") {
        await browser.click(
          command,
          `document.querySelector(".markdown-body a[href='local.md']")`,
        );
        context = await until("linked page", async () => {
          const page = (await browser.pages()).find(
            (page) => page.context !== command,
          );
          return (
            page &&
            (await browser.body(page.context))?.includes("linked fixture") &&
            page.context
          );
        });
      }
      const beforePages = new Set(
        (await browser.pages()).map((page) => page.context),
      );
      const beforeBody = await browser.body(context);
      const before = await browser.evaluate(context, "location.href");
      await browser.click(
        context,
        `document.querySelector(".markdown-body a[href^='file:']")`,
      );
      assert.equal(await browser.evaluate(context, "location.href"), before);
      assert.deepEqual(
        new Set((await browser.pages()).map((page) => page.context)),
        beforePages,
      );
      assert.equal(await browser.body(context), beforeBody);
      const start = browser.events.length;
      await browser.click(
        context,
        `Array.from(document.querySelectorAll(".markdown-body a")).find(a => a.textContent === "UNC")`,
      );
      const expected = `http://${host}/share/local.md`;
      await until("Firefox to follow the UNC-style URL", () =>
        browser.events
          .slice(start)
          .find(
            ({ method, params }) =>
              method === "network.responseCompleted" &&
              params.context === context &&
              params.response.url === expected &&
              params.response.status === 200,
          ),
      );
      await until(
        "Firefox to commit the UNC-style navigation in the same tab",
        async () =>
          (await browser.evaluate(context, "location.href")) === expected,
      );
      assert.equal(
        paths.filter((path) => path === "/share/local.md").length,
        1,
      );
      assert.deepEqual(
        new Set((await browser.pages()).map((page) => page.context)),
        beforePages,
      );
    },
  );
}
