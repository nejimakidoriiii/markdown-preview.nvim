// change cwd to ./app
if (!/^(\/|C:\\)snapshot/.test(__dirname)) {
  process.chdir(__dirname);
} else {
  process.chdir(
    process.execPath.replace(/(markdown-preview.nvim.*?app).+?$/, "$1"),
  );
}

global.console = new (require("console").Console)(process.stderr);
require("./lib/app");
