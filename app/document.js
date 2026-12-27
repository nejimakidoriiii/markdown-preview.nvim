const fs = require("fs");
const path = require("path");

const drive = /^[a-z]:[/\\]/i;

function resolveLink(source, href) {
  const hash = href.indexOf("#");
  const fragment = hash < 0 ? "" : href.slice(hash + 1);
  const rawPath = (hash < 0 ? href : href.slice(0, hash)).split("?")[0];
  if (
    !rawPath ||
    /^(\/\/|\\\\)/.test(rawPath) ||
    (/^[a-z][a-z0-9+.-]*:/i.test(rawPath) && !drive.test(rawPath))
  )
    return null;
  try {
    const decoded = decodeURIComponent(rawPath);
    if (
      !/\.(md|markdown)$/i.test(decoded) ||
      /^(\/\/|\\\\)/.test(decoded) ||
      decoded.includes("\0")
    )
      return null;
    const file = drive.test(decoded)
      ? path.win32.normalize(decoded)
      : path.isAbsolute(decoded)
        ? path.normalize(decoded)
        : path.resolve(path.dirname(source), decoded);
    return { file, fragment: decodeURIComponent(fragment) };
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
}

async function acquire(nvim, file) {
  const loaded = await nvim.call("getbufinfo", [{ bufloaded: 1 }]);
  for (const { name, bufnr } of loaded) {
    if (!name) continue;
    const absoluteName = path.isAbsolute(name)
      ? name
      : await nvim.call("fnamemodify", [name, ":p"]);
    if (path.normalize(absoluteName) !== file) continue;
    const content = await nvim.call("getbufline", [bufnr, 1, "$"]);
    if (content.length) return { content, bufnr };
    break;
  }
  if (process.platform !== "win32" && drive.test(file)) return null;
  let handle;
  try {
    handle = await fs.promises.open(
      file,
      fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
    );
    if (!(await handle.stat()).isFile()) return null;
    const text = await handle.readFile({ encoding: "utf8" });
    return {
      content: text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n"),
      bufnr: null,
    };
  } catch (error) {
    if (
      [
        "ENOENT",
        "ENOTDIR",
        "EACCES",
        "EPERM",
        "EISDIR",
        "ELOOP",
        "ENXIO",
      ].includes(error.code)
    )
      return null;
    throw error;
  } finally {
    if (handle) await handle.close();
  }
}

module.exports = { resolveLink, acquire };
