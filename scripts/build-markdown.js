const path = require("path");
const webpackPath = require.resolve("webpack", {
  paths: [require.resolve("next/package.json")],
});
const webpack = require(webpackPath);
const UglifyJsPlugin = require(
  require.resolve("uglifyjs-webpack-plugin", { paths: [webpackPath] }),
);

webpack(
  {
    mode: "production",
    target: "node",
    optimization: {
      minimizer: [
        new UglifyJsPlugin({
          parallel: false,
          uglifyOptions: { compress: false },
        }),
      ],
    },
    entry: path.resolve(__dirname, "../app/pages/renderer.js"),
    output: {
      path: path.resolve(__dirname, "../app/lib"),
      filename: "markdown.js",
      libraryTarget: "commonjs2",
      hashFunction: "sha256",
    },
    resolve: {
      alias: {
        katex$: path.resolve(__dirname, "../app/_static/katex@0.15.3.js"),
      },
    },
    performance: { hints: false },
  },
  (error, stats) => {
    if (error || stats.hasErrors()) {
      process.stderr.write(
        `${error || stats.toString({ all: false, errors: true })}\n`,
      );
      process.exitCode = 1;
    }
  },
);
