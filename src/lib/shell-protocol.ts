import type { Completion } from "./terminal-completion";

export const HOME = "/home/visitor";
export type Request =
  | { kind: "run"; line: string; columns: number; rows: number }
  | { kind: "complete"; line: string; cursor: number }
  | { kind: "interrupt" };

export type Reply = {
  output?: string;
  directory?: string;
  completion?: Completion | null;
  action?: "theme" | "clear" | "mind";
};

export function prompt(directory: string): string {
  const path =
    directory === HOME || directory.startsWith(HOME + "/")
      ? "~" + directory.slice(HOME.length)
      : directory;
  return "visitor@aaron " + path + " % ";
}
