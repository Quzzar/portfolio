import { Bash, defineCommand, type CommandName } from "just-bash/browser";
import { PROJECTS, ABOUT as about, CONTACT as contact } from "./commands";
import { completeToken } from "./terminal-completion";
import { HOME, type Request, type Reply } from "./shell-protocol";

const tools: CommandName[] = [
  "echo",
  "cat",
  "printf",
  "ls",
  "mkdir",
  "mktemp",
  "rmdir",
  "touch",
  "rm",
  "cp",
  "mv",
  "ln",
  "chmod",
  "pwd",
  "readlink",
  "head",
  "tail",
  "wc",
  "stat",
  "grep",
  "fgrep",
  "egrep",
  "rg",
  "sed",
  "awk",
  "sort",
  "uniq",
  "comm",
  "cut",
  "paste",
  "tr",
  "rev",
  "nl",
  "fold",
  "expand",
  "unexpand",
  "strings",
  "split",
  "column",
  "join",
  "tee",
  "find",
  "basename",
  "dirname",
  "tree",
  "du",
  "env",
  "printenv",
  "alias",
  "unalias",
  "xargs",
  "true",
  "false",
  "bash",
  "sh",
  "jq",
  "base64",
  "diff",
  "date",
  "sleep",
  "timeout",
  "time",
  "seq",
  "expr",
  "md5sum",
  "sha1sum",
  "sha256sum",
  "file",
  "which",
  "tac",
  "od",
];
const work = PROJECTS.map((p) =>
  [p.name, p.detail, p.url].filter(Boolean).join("\n"),
).join("\n\n");
const mindHint = 'mind: locked\ntype "um" to release\n';
const help =
  "about  work  contact  resume\ntheme  clear  history  exit\npwd  ls  cd  cat  tree  find\necho  grep  sort  wc  help -a";
const history: string[] = [];
const site: Record<string, () => string> = {
  about: () => about,
  contact: () => contact,
  email: () => contact,
  work: () => work,
  projects: () => work,
  resume: () => location.origin + "/resume/Resume.pdf",
  hello: () => help,
  hi: () => help,
  whoami: () => "visitor",
  hostname: () => "aaron",
  history: () =>
    history
      .map((line, i) => String(i + 1).padStart(4) + "  " + line)
      .join("\n"),
};
const builtins = [
  "cd",
  "export",
  "unset",
  "source",
  "read",
  "type",
  "test",
  "exit",
  "help",
  "theme",
  "clear",
  "set",
  "shift",
  "pushd",
  "popd",
  "dirs",
  "let",
  "declare",
  "eval",
  "return",
  "local",
  "command",
  "alias",
  "unalias",
];
const commands = [
  ...new Set([...tools, ...builtins, ...Object.keys(site)]),
].sort();
let cwd = HOME;
let env: Record<string, string> | undefined;
let active: AbortController | undefined;
let status = 0;

/** Wake sleeping pipelines immediately so cancellation keeps the virtual filesystem. */
function sleep(ms: number): Promise<void> {
  const signal = active?.signal;
  return new Promise((resolve) => {
    const timer = setTimeout(done, Math.min(ms, 10000));
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    if (signal?.aborted) done();
    else signal?.addEventListener("abort", done, { once: true });
  });
}
const shell = new Bash({
  cwd,
  env: {
    HOME,
    USER: "visitor",
    LOGNAME: "visitor",
    HOSTNAME: "aaron",
    TERM: "xterm-256color",
    SHELL: "/bin/bash",
    LANG: "en_US.UTF-8",
  },
  files: {
    [HOME + "/about.txt"]: about + "\n",
    [HOME + "/work.txt"]: work + "\n",
    [HOME + "/contact.txt"]: contact + "\n",
    "/etc/hostname": "aaron\n",
    "/etc/passwd": "visitor:x:1000:1000:Visitor:/home/visitor:/bin/bash\n",
    ...Object.fromEntries(
      PROJECTS.filter((p) => p.detail).map((p) => [
        HOME +
          "/projects/" +
          p.url.split("/").filter(Boolean).at(-1)!.toLowerCase() +
          ".txt",
        [p.name, p.detail, p.url, ""].join("\n"),
      ]),
    ),
  },
  commands: tools,
  sleep,
  executionLimits: {
    maxExecutionTimeMs: 10000,
    maxOutputSize: 65536,
    maxFileSystemBytes: 8 * 1024 * 1024,
    maxCommandCount: 3000,
    maxLoopIterations: 10000,
    maxSourceBytes: 32768,
  },
  customCommands: Object.entries(site).map(([name, text]) =>
    defineCommand(name, async () => ({
      stdout: text() + "\n",
      stderr: "",
      exitCode: 0,
    })),
  ),
});
const initialized = shell.fs.mkdir("/tmp", { recursive: true });

async function handle(
  request: Exclude<Request, { kind: "interrupt" }>,
): Promise<Reply> {
  await initialized;
  if (request.kind === "complete") {
    return {
      completion: await completeToken(
        request.line,
        request.cursor,
        [
          ...commands,
          ...Object.keys(env ?? {})
            .filter((key) => key.startsWith("BASH_ALIAS_"))
            .map((key) => key.slice(11)),
        ],
        shell.fs,
        cwd,
        env?.["HOME"] ?? HOME,
      ),
    };
  }
  let line = request.line.trim();
  if (/^!(?:!|[1-9]\d*)$/.test(line)) {
    const prior =
      line === "!!" ? history.at(-1) : history[Number(line.slice(1)) - 1];
    if (!prior) return { output: "bash: " + line + ": event not found" };
    line = prior;
  }
  const previous = status;
  status = 0;
  history.push(line);
  if (history.length > 50) history.shift();
  // The bare interactive example reveals the hint. Expressions still use Bash test.
  if (line === "test") {
    status = 127;
    return { output: "bash: test: command not found\n" + mindHint };
  }
  switch (line.toLowerCase()) {
    case "um":
      return { action: "mind" };
    case "theme":
      return { action: "theme" };
    case "clear":
    case "quit":
    case "exit":
      return { action: "clear" };
    case "?":
    case "help":
      return { output: help };
    case "help -a":
      return { output: commands.join("  ") };
  }
  const controller = new AbortController();
  active = controller;
  try {
    // Each exec starts a fresh parser. Restore interactive alias expansion and $?.
    const script =
      "shopt -s expand_aliases; (exit " +
      previous +
      ")\n" +
      (line === "résumé" ? "resume" : line);
    const result = await shell.exec(script, {
      cwd,
      env: {
        ...env,
        COLUMNS: String(request.columns),
        LINES: String(request.rows),
      },
      replaceEnv: env !== undefined,
      signal: controller.signal,
    });
    if (controller.signal.aborted) {
      status = 130;
      return { output: "^C" };
    }
    status = result.exitCode;
    env = result.env;
    cwd = env["PWD"] ?? cwd;
    const hint =
      result.exitCode === 127 && result.stderr.includes("command not found")
        ? mindHint
        : "";
    return { directory: cwd, output: result.stdout + result.stderr + hint };
  } catch (error) {
    if (!controller.signal.aborted) throw error;
    status = 130;
    return { output: "^C" };
  } finally {
    active = undefined;
  }
}

self.addEventListener(
  "message",
  async (event: MessageEvent<{ id: number; request: Request }>) => {
    const { id, request } = event.data;
    if (request.kind === "interrupt") {
      active?.abort();
      return;
    }
    try {
      self.postMessage({ id, reply: await handle(request) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Command failed";
      self.postMessage({ id, reply: { output: "bash: " + message } });
    }
  },
);
