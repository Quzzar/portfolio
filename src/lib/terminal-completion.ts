import type { IFileSystem } from "just-bash/browser";

export type Completion = {
  before: string;
  after: string;
  choices: string[];
  index: number;
};

/** Resolve the token at the caret against the current virtual working directory. */
export async function completeToken(
  line: string,
  cursor: number,
  commands: string[],
  fs: IFileSystem,
  cwd: string,
  home: string,
): Promise<Completion | null> {
  const left = line.slice(0, cursor);
  const token = left.match(/(?:\\ |[^\s|;&<>])*$/)?.[0] ?? "";
  const start = cursor - token.length;
  const before = line.slice(0, start);
  const right = line.slice(cursor).match(/^[^\s|;&<>]*/)?.[0] ?? "";
  const segment = before.split(/[|;&]/).at(-1)?.trim() ?? "";
  const command = segment.split(/\s+/)[0];
  const path = token.replaceAll("\\ ", " ");
  const slash = path.lastIndexOf("/") + 1;
  let choices: string[];
  if (!segment && !slash) {
    choices = commands.filter((name) => name.startsWith(token));
  } else if (command === "ls" && token.startsWith("-")) {
    choices = ["-a", "-l", "-la", "-lh", "-R"].filter((flag) =>
      flag.startsWith(token),
    );
  } else {
    const prefix = path.slice(0, slash);
    const fragment = path.slice(slash);
    const dir = fs.resolvePath(cwd, prefix.replace(/^~\//, home + "/") || ".");
    if (!(await fs.exists(dir)) || !(await fs.stat(dir)).isDirectory)
      return null;
    const entries = await fs.readdirWithFileTypes!(dir);
    choices = entries
      .filter(
        (e) =>
          e.name.startsWith(fragment) &&
          (!e.name.startsWith(".") || fragment.startsWith(".")) &&
          (command !== "cd" || e.isDirectory),
      )
      .map((e) =>
        (prefix + e.name + (e.isDirectory ? "/" : "")).replaceAll(" ", "\\ "),
      );
  }
  if (!choices.length) return null;
  return {
    before,
    after: line.slice(cursor + right.length),
    choices: choices.sort().slice(0, 200),
    index: -1,
  };
}
