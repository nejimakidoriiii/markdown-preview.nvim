const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { pipeline } = require("stream");

const app = process.cwd();

function stream(res, file, contentType) {
  if (contentType) res.setHeader("Content-Type", contentType);
  return pipeline(fs.createReadStream(file), res, (error) => {
    if (error && !res.destroyed) res.destroy(error);
  });
}

function notFound(res) {
  res.statusCode = 404;
  return stream(
    res,
    path.join(app, "out", "404.html"),
    "text/html; charset=utf-8",
  );
}

function documentNotFound(res) {
  res.statusCode = 404;
  return stream(
    res,
    path.join(app, "document-not-found.html"),
    "text/html; charset=utf-8",
  );
}

function routes(requestPath, res, css) {
  if (/^\/(?:(?:page\/)?\d+|document\/[a-f0-9]{36})$/.test(requestPath)) {
    return stream(
      res,
      path.join(app, "out", "index.html"),
      "text/html; charset=utf-8",
    );
  }
  if (
    !/^\/(?:_next|_static)\/[\w./@-]+$/.test(requestPath) ||
    requestPath
      .split("/")
      .some((segment) => segment === ".." || segment === ".")
  )
    return notFound(res);
  const file =
    css && fs.existsSync(css)
      ? css
      : path.join(
          app,
          requestPath.startsWith("/_next/") ? "out" : "",
          requestPath,
        );
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return notFound(res);
  const mime = {
    ".js": "application/javascript",
    ".css": "text/css",
    ".ico": "image/x-icon",
  };
  return stream(res, file, mime[path.extname(requestPath)]);
}

function image(res, fileDir, src) {
  let imgPath;
  try {
    imgPath = decodeURIComponent(decodeURIComponent(src)).replace(/\\ /g, " ");
  } catch (error) {
    if (error instanceof URIError) return notFound(res);
    throw error;
  }
  if (process.env.MINGW_HOME && !fileDir.includes(":")) {
    fileDir = execFileSync("cygpath.exe", ["-w", "-a", "--", fileDir], {
      encoding: "utf8",
    }).trimEnd();
  }
  if (!/^[\\/]/.test(imgPath)) {
    imgPath = path.join(fileDir, imgPath);
  } else if (!fs.existsSync(imgPath)) {
    for (let parent = path.dirname(fileDir); ; parent = path.dirname(parent)) {
      const candidate = path.join(parent, imgPath);
      if (fs.existsSync(candidate)) {
        imgPath = candidate;
        break;
      }
      if (parent === path.dirname(parent)) break;
    }
  }
  if (!fs.existsSync(imgPath) || !fs.statSync(imgPath).isFile())
    return notFound(res);
  const mime = {
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".gif": "image/gif",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
  };
  return stream(res, imgPath, mime[path.extname(imgPath).toLowerCase()]);
}

module.exports = { routes, notFound, documentNotFound, image };
