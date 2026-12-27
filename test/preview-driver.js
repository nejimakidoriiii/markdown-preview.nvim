const assert = require("node:assert/strict");
const { execFile, spawn } = require("node:child_process");
const { mkdir, mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { join, resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { promisify } = require("node:util");

const exec = promisify(execFile);
const root = resolve(__dirname, "..");
const pluginRoot = process.env.MKDP_TEST_PLUGIN_ROOT || root;
const timeout = 8000;

async function until(description, observe) {
  const deadline = Date.now() + timeout;
  do {
    const result = await observe();
    if (result) return result;
    await delay(25);
  } while (Date.now() < deadline);
  assert.fail(`Timed out waiting for ${description}`);
}

async function workspace(t) {
  const dir = await mkdtemp(
    join(process.env.MKDP_TEST_TMPDIR || join(root, "test"), ".preview-"),
  );
  const cleanups = [];
  t.after(async () => {
    try {
      for (const cleanup of cleanups.reverse()) await cleanup();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  const home = join(dir, "home");
  const cwd = join(dir, "unrelated");
  await mkdir(home);
  await mkdir(cwd);
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    XDG_CONFIG_HOME: join(home, "config"),
    XDG_CACHE_HOME: join(home, "cache"),
    XDG_DATA_HOME: join(home, "data"),
    XDG_STATE_HOME: join(home, "state"),
    XDG_RUNTIME_DIR: home,
  };
  return { dir, cwd, env, cleanups };
}

function launch(command, args, { cwd, env, cleanups }) {
  const child = spawn(command, args, {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const exited = new Promise((resolve) => {
    child.once("error", (error) => {
      output += error.message;
    });
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      output = (output + chunk).slice(-8192);
    });
  }
  cleanups.push(async () => {
    child.kill("SIGTERM");
    const kill = setTimeout(() => child.kill("SIGKILL"), 1000);
    try {
      await exited;
    } finally {
      clearTimeout(kill);
    }
  });
  return { output: () => output, exited };
}

async function firefox(space) {
  const profile = join(space.dir, "firefox");
  await mkdir(profile);
  const { output } = launch(
    "firefox",
    [
      "--headless",
      "--no-remote",
      "--profile",
      profile,
      "--remote-debugging-port",
      "0",
      "about:blank",
    ],
    space,
  );
  const address = await until(
    "Firefox WebDriver BiDi endpoint",
    () =>
      output().match(
        /WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)/,
      )?.[1],
  );
  const ws = new WebSocket(`${address}/session`);
  space.cleanups.push(() => ws.close());
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
    ws.addEventListener("close", reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener("message", ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.type === "event") events.push(msg);
    if (pending.has(msg.id)) pending.get(msg.id)(msg);
  });
  async function send(method, params) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Firefox did not respond to ${method}`));
      }, timeout);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        pending.delete(id);
        if (msg.type === "success") resolve(msg.result);
        else reject(new Error(`${method}: ${msg.error}: ${msg.message}`));
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send("session.new", { capabilities: {} });
  await send("session.subscribe", {
    events: [
      "browsingContext.contextCreated",
      "network.beforeRequestSent",
      "network.responseCompleted",
    ],
  });

  async function pages() {
    return (await send("browsingContext.getTree", { maxDepth: 0 })).contexts;
  }

  async function evaluate(context, expression) {
    const reply = await send("script.evaluate", {
      expression,
      target: { context },
      awaitPromise: false,
    });
    assert.equal(reply.type, "success", JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  }

  async function click(context, element) {
    await send("browsingContext.activate", { context });
    const point = JSON.parse(
      await evaluate(
        context,
        `(() => {
      const element = ${element}
      if (!element) throw new Error('Click target missing')
      element.scrollIntoView({ block: 'center' })
      const rect = element.getBoundingClientRect()
      return JSON.stringify([Math.round(rect.x + Math.min(rect.width / 2, 10)), Math.round(rect.y + rect.height / 2)])
    })()`,
      ),
    );
    await send("input.performActions", {
      context,
      actions: [
        {
          type: "pointer",
          id: "mouse",
          parameters: { pointerType: "mouse" },
          actions: [
            { type: "pointerMove", x: point[0], y: point[1] },
            { type: "pointerDown", button: 0 },
            { type: "pointerUp", button: 0 },
          ],
        },
      ],
    });
  }

  const body = (context) =>
    evaluate(context, 'document.querySelector(".markdown-body")?.textContent');
  return { pages, evaluate, click, send, events, body };
}

const vimString = (value) => `'${value.replace(/'/g, "''")}'`;

async function editor(space, initialFile, runtime = pluginRoot) {
  const init = join(space.dir, "init.vim");
  const addressFile = join(space.dir, "preview-url");
  const socketFile = join(space.dir, "nvim-address");
  await writeFile(
    init,
    [
      `execute 'set runtimepath^=' . fnameescape(${vimString(runtime)})`,
      "set hidden",
      "set shada=",
      "set updatetime=60000",
      "let g:mkdp_open_ip = '127.0.0.1'",
      "let g:mkdp_auto_close = 0",
      "let g:mkdp_browserfunc = 'RecordPreviewUrl'",
      "function! RecordPreviewUrl(url) abort",
      `  call writefile([a:url], ${vimString(addressFile)})`,
      "endfunction",
      "filetype on",
    ].join("\n"),
  );
  const args = [
    "--headless",
    "--listen",
    "127.0.0.1:0",
    "-u",
    init,
    "-i",
    "NONE",
    "-n",
    "-c",
    `call writefile([v:servername], ${vimString(socketFile)})`,
  ];
  args.push(initialFile);
  const { output, exited } = launch("nvim", args, space);
  async function readWhenPresent(file) {
    try {
      return (await readFile(file, "utf8")).trim();
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return false;
    }
  }
  const socket = await until("Neovim RPC address", () =>
    readWhenPresent(socketFile),
  );
  const expression = async (expression) =>
    (
      await exec("nvim", ["--server", socket, "--remote-expr", expression], {
        cwd: space.cwd,
        env: space.env,
        timeout,
      })
    ).stdout.trim();
  const command = (cmd) => expression(`execute(${vimString(cmd)})`);
  async function start(commandName = "MarkdownPreview") {
    await rm(addressFile, { force: true });
    await command(commandName);
    try {
      return await until("the MarkdownPreview browser callback", () =>
        readWhenPresent(addressFile),
      );
    } catch (error) {
      throw new Error(`${error.message}\n${output()}`, { cause: error });
    }
  }

  async function quit() {
    await expression("timer_start(10, { -> execute('qa!') })");
    assert.deepEqual(await exited, { code: 0, signal: null }, output());
  }

  return { expression, command, start, quit };
}

module.exports = { workspace, firefox, editor, until, vimString };
