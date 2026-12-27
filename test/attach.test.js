const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createRequire } = require("node:module");
const { test } = require("node:test");

const adapterPath = require.resolve("../app/lib/attach");
const adapterRequire = createRequire(adapterPath);
const transport = adapterRequire("@chemzqm/neovim/lib/attach/attach");

test("the preview adapter handles both Vim and Neovim notification payloads", async (t) => {
  const client = new EventEmitter();
  client.channelId = Promise.resolve(3);
  client.setVar = t.mock.fn(async () => {});
  t.mock.method(transport, "attach", () => client);
  const plugin = require(adapterPath).default({});
  const methods = [
    ["refresh_content", "refreshPage", { bufnr: 7 }],
    ["close_page", "closePage", { bufnr: 7 }],
    ["delete_buffer", "deleteBuffer", { bufnr: 7 }],
    ["open_browser", "openBrowser", { bufnr: 7, combineOnly: 0 }],
  ];
  const app = Object.fromEntries(
    methods.map(([, name]) => [name, t.mock.fn()]),
  );
  plugin.init(app);

  for (const [notification, name, event] of methods) {
    client.emit("notification", notification, [event]);
    client.emit("notification", notification, event);
    assert.deepEqual(
      app[name].mock.calls.map((call) => call.arguments),
      [[event], [event]],
    );
  }
  await client.channelId;
  assert.deepEqual(client.setVar.mock.calls[0].arguments, [
    "mkdp_node_channel_id",
    3,
  ]);
});
