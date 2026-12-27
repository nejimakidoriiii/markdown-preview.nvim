const http = require("http");
const path = require("path");
const { randomBytes } = require("crypto");
const { resolveLink, acquire } = require("./document");
const { renderMarkdown } = require("./lib/markdown");
const opener = require("./lib/util/opener");
const logger = require("./lib/util/logger")("app/server");
const { getIP } = require("./lib/util/getIP");
const { routes, notFound, documentNotFound, image } = require("./routes");

exports.run = async function () {
  const { plugin } = require("./nvim");
  const nvim = plugin.nvim;
  const commandPages = new Map();
  const independentPages = new Map();
  const renderedPages = new Map();
  let stopped = false;

  const openToTheWorld = await nvim.getVar("mkdp_open_to_the_world");
  const port =
    (await nvim.getVar("mkdp_port")) ||
    8080 + Number(`${Date.now()}`.slice(-3));

  function json(res, body) {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
  }

  function discardRender(page) {
    if (page.render) renderedPages.delete(page.render.key);
    page.render = null;
  }

  function setContent(page, data) {
    const previous = page.render;
    const text = data.content.join("\n");
    const options = JSON.stringify(data.options);
    const name = data.name;
    if (
      !previous ||
      previous.text !== text ||
      previous.options !== options ||
      previous.name !== name
    ) {
      const key = randomBytes(18).toString("hex");
      const links = new Map();
      const images = [];
      const html = renderMarkdown(
        data.content,
        data.options,
        (href) => {
          if (!path.isAbsolute(name)) return null;
          const link = resolveLink(name, href);
          if (!link) return null;
          const linkId = String(links.size);
          links.set(linkId, link);
          return `${key}/${linkId}`;
        },
        (src) => {
          const index = images.push(src) - 1;
          return `/_mkdp/image/${key}/${index}`;
        },
      );
      discardRender(page);
      page.render = { key, links, images, html, name, text, options };
    }
    page.bufnr = data.bufnr;
    const { content, ...settings } = data;
    page.data = {
      ...settings,
      content: page.render.html,
      lineCount: content.length,
      fragment: page.fragment,
      sourcePage: page.sourcePage,
    };
    if (page.clients.size) renderedPages.set(page.render.key, page);
    for (const client of page.clients)
      client.emit("refresh_content", page.data);
  }

  async function documentData(file) {
    const source = await acquire(nvim, file);
    if (!source) return null;
    const settings = await nvim.call("mkdp#rpc#snapshot", [source.bufnr || 0]);
    return { ...settings, ...source, name: file };
  }

  async function serve(req, res) {
    const requestPath = req.url.split("?")[0];
    res.setHeader("Referrer-Policy", "same-origin");
    const linkRequest = /^\/_mkdp\/open\/([a-f0-9]{36})\/(\d+)$/.exec(
      requestPath,
    );
    if (linkRequest && req.method === "POST") {
      const [, key, id] = linkRequest;
      const page = renderedPages.get(key);
      const link =
        page &&
        page.sourcePage === req.headers["x-mkdp-source-page"] &&
        page.render.links.get(id);
      if (!link) return notFound(res);
      const data = await documentData(link.file);
      if (!data || renderedPages.get(key) !== page || stopped)
        return notFound(res);
      const pageId = randomBytes(18).toString("hex");
      const next = {
        sourcePage: pageId,
        file: link.file,
        fragment: link.fragment,
        pending: true,
        clients: new Set(),
      };
      setContent(next, data);
      independentPages.set(pageId, next);
      res.setHeader("Cache-Control", "no-store");
      return json(res, { url: `/document/${pageId}` });
    }

    const documentRequest = /^\/document\/([a-f0-9]{36})$/.exec(requestPath);
    if (documentRequest) {
      const [, id] = documentRequest;
      const page = independentPages.get(id);
      if (!page) return notFound(res);
      res.setHeader("Cache-Control", "no-store");
      if (page.pending) {
        page.pending = false;
      } else {
        const data = await documentData(page.file);
        if (independentPages.get(id) !== page) return notFound(res);
        if (!data) {
          discardRender(page);
          page.data = null;
          return documentNotFound(res);
        }
        setContent(page, data);
      }
      return routes(requestPath, res);
    }

    const imageRequest = /^\/_mkdp\/image\/([a-f0-9]{36})\/(\d+)$/.exec(
      requestPath,
    );
    if (imageRequest) {
      const [, key, index] = imageRequest;
      const page = renderedPages.get(key);
      const src = page && page.render.images[Number(index)];
      if (src === undefined || src === null) return notFound(res);
      const imagePath = await nvim.getVar("mkdp_images_path");
      if (renderedPages.get(key) !== page) return notFound(res);
      res.setHeader("Cache-Control", "no-store");
      return image(res, imagePath || path.dirname(page.render.name), src);
    }

    const commandRequest = /^\/(?:page\/)?(\d+)$/.exec(requestPath);
    if (commandRequest) {
      return commandPages.has(commandRequest[1])
        ? routes(requestPath, res)
        : notFound(res);
    }
    if (
      requestPath === "/_static/markdown.css" ||
      requestPath === "/_static/highlight.css"
    ) {
      const key =
        requestPath === "/_static/markdown.css"
          ? "mkdp_markdown_css"
          : "mkdp_highlight_css";
      return routes(requestPath, res, await nvim.getVar(key));
    }
    return routes(requestPath, res);
  }

  const server = http.createServer((req, res) => {
    serve(req, res).catch((error) => {
      logger.error("Preview HTTP request failed", error.code || error.name);
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
  });
  const io = require("socket.io")(server);

  const hasCommandClient = () =>
    Array.from(commandPages.values()).some((page) => page.clients.size > 0);

  io.on("connection", (client) => {
    const { bufnr, pageId } = client.handshake.query;
    const page = pageId
      ? independentPages.get(pageId)
      : commandPages.get(bufnr);
    if (!page || stopped) return client.disconnect(true);
    page.clients.add(client);
    client.on("disconnect", () => {
      page.clients.delete(client);
      if (!page.clients.size && page.render)
        renderedPages.delete(page.render.key);
      if (!pageId && !stopped)
        nvim.setVar("mkdp_clients_active", Number(hasCommandClient()));
    });
    if (!pageId) nvim.setVar("mkdp_clients_active", 1);
    if (page.render) renderedPages.set(page.render.key, page);
    if (client.connected && page.data)
      client.emit("refresh_content", page.data);
  });

  function closePage(page) {
    discardRender(page);
    for (const client of page.clients) client.emit("close_page");
    page.clients.clear();
  }

  server.listen(
    { host: openToTheWorld ? "0.0.0.0" : "127.0.0.1", port },
    () => {
      plugin.init({
        async refreshPage({ bufnr }) {
          if (stopped) return;
          const data = await nvim.call("mkdp#rpc#snapshot", [bufnr]);
          if (!data.content || stopped) return;
          const command = commandPages.get(String(bufnr));
          if (command) setContent(command, { ...data, bufnr });
          for (const page of independentPages.values()) {
            if (page.data && page.file === data.name)
              setContent(page, { ...data, bufnr });
          }
        },
        closePage({ bufnr }) {
          const key = String(bufnr);
          const page = commandPages.get(key);
          if (page) {
            commandPages.delete(key);
            closePage(page);
          }
        },
        deleteBuffer({ bufnr }) {
          for (const [id, page] of independentPages) {
            if (page.bufnr !== bufnr) continue;
            independentPages.delete(id);
            closePage(page);
          }
        },
        closeAllPages() {
          stopped = true;
          for (const page of commandPages.values()) closePage(page);
          for (const page of independentPages.values()) closePage(page);
          commandPages.clear();
          independentPages.clear();
        },
        async openBrowser({ bufnr, combineOnly }) {
          const combine = await nvim.getVar("mkdp_combine_preview");
          const connected = combine && hasCommandClient();
          if (!connected && combineOnly) return;
          const data = await nvim.call("mkdp#rpc#snapshot", [bufnr]);
          if (!data.content || stopped) return;
          const key = String(bufnr);
          let page = commandPages.get(key);
          if (!page) {
            page = {
              clients: new Set(),
              fragment: "",
              sourcePage: randomBytes(18).toString("hex"),
            };
            commandPages.set(key, page);
          }
          setContent(page, { ...data, bufnr });
          if (connected) {
            for (const other of commandPages.values()) {
              if (other === page) continue;
              for (const client of other.clients)
                client.emit("change_bufnr", bufnr);
            }
            return;
          }
          const openIp = await nvim.getVar("mkdp_open_ip");
          const openHost = openIp || (openToTheWorld ? getIP() : "localhost");
          const url = `http://${openHost}:${port}/page/${bufnr}`;
          const browserfunc = await nvim.getVar("mkdp_browserfunc");
          if (stopped) return;
          if (browserfunc) {
            nvim.call(browserfunc, [url]);
          } else {
            const browser = await nvim.getVar("mkdp_browser");
            if (stopped) return;
            opener(url, ...(browser ? [browser] : [])).on("error", (err) => {
              nvim.call("mkdp#util#echo_messages", [
                "Error",
                [err.name, err.message],
              ]);
            });
          }
          const echoUrl = await nvim.getVar("mkdp_echo_preview_url");
          if (!stopped && echoUrl) {
            nvim.call("mkdp#util#echo_url", [url]);
          }
        },
      });

      nvim.call("mkdp#util#open_browser");
    },
  );
};
