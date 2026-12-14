import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Terminal as Xterm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Readline } from "xterm-readline";
import { Mind } from "../lib/mind";
import { Shell, HOME, prompt } from "../lib/shell";
import type { Completion } from "../lib/terminal-completion";
import { useAtomValue } from "jotai";
import { themeAtom } from "../atoms/theme";
import { DARK_PALETTE, LIGHT_PALETTE, tokens } from "../styles/theme.css";
import * as styles from "../styles/home.css";
import "@xterm/xterm/css/xterm.css";

import type { Point } from "../lib/territory";

export type TerminalHandle = { focus: () => void };
type Props = {
  onTheme: (origin: Point) => void;
};

/** A VT terminal emulator and local shell controller, with a site command vocabulary. */
export const Terminal = forwardRef<TerminalHandle, Props>(
  function Terminal(props, ref) {
    const host = useRef<HTMLDivElement>(null);
    const terminal = useRef<Xterm | null>(null);
    const callbacks = useRef(props);
    const [error, setError] = useState("");
    const theme = useAtomValue(themeAtom);
    const palette = theme === "light" ? LIGHT_PALETTE : DARK_PALETTE;
    useEffect(() => {
      callbacks.current = props;
    });
    useImperativeHandle(ref, () => ({
      focus: () => terminal.current?.focus(),
    }));

    useEffect(() => {
      const element = host.current;
      if (!element) return;
      let disposed = false;
      const term = new Xterm({
        fontFamily: tokens.font,
        fontSize: window.innerWidth <= 520 ? 15 : 18,
        lineHeight: 1.3,
        cursorStyle: "block",
        cursorInactiveStyle: "block",
        cursorBlink: true,
        scrollback: 1000,
        screenReaderMode: true,
        convertEol: true,
        allowProposedApi: false,
      });
      terminal.current = term;
      const echo = new Readline();
      const shell = new Shell();
      let directory = HOME;
      let running = false;
      let mind: Mind | undefined;
      const recent: string[] = [];
      let search: { query: string; index: number } | undefined;
      const typeahead: string[] = [];
      echo.setCtrlCHandler(() => {
        typeahead.length = 0;
        if (mind) mind.stop("^C\n");
        else shell.interrupt();
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.loadAddon(new WebLinksAddon());
      term.loadAddon(echo);
      term.open(element);
      term.textarea?.setAttribute("aria-label", "Terminal input");
      term.textarea?.setAttribute("autocapitalize", "off");
      term.textarea?.setAttribute("autocorrect", "off");
      term.textarea?.setAttribute("enterkeyhint", "go");
      term.textarea?.setAttribute("spellcheck", "false");
      let completion: Completion | null = null;
      let generation = 0;
      let completing = Promise.resolve();
      const resetCompletion = () => {
        completion = null;
        generation++;
      };
      const data = term.onData((input) => {
        search = undefined;
        resetCompletion();
        if (mind) {
          if (input === "q") mind.cancelDownload();
          return;
        }
        if (
          running &&
          input !== "\x03" &&
          input !== "\x0c" &&
          typeahead.length < 512
        )
          typeahead.push(input);
      });
      async function complete(direction: number): Promise<void> {
        const revision = generation;
        await echo.whenReady();
        if (disposed || revision !== generation) return;
        if (completion) {
          completion.index =
            (completion.index + direction + completion.choices.length) %
            completion.choices.length;
          const choice = completion.choices[completion.index] ?? "";
          const value = completion.before + choice;
          echo.updateLine(value + completion.after, value.length);
          return;
        }
        const { completion: next } = await shell.request({
          kind: "complete",
          line: echo.getLine(),
          cursor: echo.getCursor(),
        });
        if (!next || disposed || revision !== generation) return;
        if (next.choices.length === 1) {
          const value =
            next.before +
            next.choices[0] +
            (next.choices[0]?.endsWith("/") || next.after.startsWith(" ")
              ? ""
              : " ");
          echo.updateLine(value + next.after, value.length);
        } else {
          completion = next;
          await echo.showCompletions(next.choices);
        }
      }
      term.attachCustomKeyEventHandler((event) => {
        if (event.type !== "keydown") return true;
        if (
          [
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
            "Home",
            "End",
            "PageUp",
            "PageDown",
            "Backspace",
          ].includes(event.key)
        )
          event.preventDefault();
        if (event.ctrlKey && event.key.toLowerCase() === "r") {
          event.preventDefault();
          if (running || mind) return false;
          resetCompletion();
          search ??= { query: echo.getLine(), index: recent.length };
          while (search.index > 0) {
            const prior = recent[--search.index];
            if (prior?.includes(search.query)) {
              echo.updateLine(prior);
              return false;
            }
          }
          echo.updateLine(search.query);
          search = undefined;
          return false;
        }
        if ((running || mind) && event.key === "Tab") return false;
        if (event.key === "Escape") {
          resetCompletion();
          term.blur();
          return false;
        }
        if (event.key === "Tab") {
          if (event.shiftKey && !completion) {
            term.blur();
            return false;
          }
          event.preventDefault();
          const revision = generation;
          completing = completing
            .then(() => {
              if (generation !== revision || disposed) return;
              return complete(event.shiftKey ? -1 : 1);
            })
            .catch((reason: unknown) => {
              console.error("Terminal completion failed.", reason);
              setError("Completion could not finish. Try typing the command.");
            });
          return false;
        }
        if (event.metaKey && event.key.toLowerCase() === "a") {
          event.preventDefault();
          term.selectAll();
          return false;
        }
        if (
          (event.altKey || event.metaKey) &&
          (event.key === "ArrowLeft" || event.key === "ArrowRight")
        ) {
          event.preventDefault();
          resetCompletion();
          const line = echo.getLine();
          const cursor = echo.getCursor();
          const next = event.metaKey
            ? event.key === "ArrowLeft"
              ? 0
              : line.length
            : event.key === "ArrowLeft"
              ? line.slice(0, cursor).replace(/\S+\s*$/, "").length
              : cursor + (line.slice(cursor).match(/^\s*\S+/)?.[0].length ?? 0);
          echo.updateLine(line, next);
          return false;
        }
        if (
          event.ctrlKey &&
          ["b", "f", "p", "n"].includes(event.key.toLowerCase())
        ) {
          event.preventDefault();
          resetCompletion();
          const sequence: Record<string, string> = {
            b: "\x1b[D",
            f: "\x1b[C",
            p: "\x1b[A",
            n: "\x1b[B",
          };
          term.input(sequence[event.key.toLowerCase()] ?? "", true);
          return false;
        }
        if (
          (event.ctrlKey && event.key.toLowerCase() === "w") ||
          (event.altKey && event.key === "Backspace")
        ) {
          event.preventDefault();
          resetCompletion();
          const line = echo.getLine();
          const cursor = echo.getCursor();
          const cut = line.slice(0, cursor).replace(/\S+\s*$/, "").length;
          echo.updateLine(line.slice(0, cut) + line.slice(cursor), cut);
          return false;
        }
        if (
          event.key !== "Shift" &&
          event.key !== "Control" &&
          event.key !== "Alt" &&
          event.key !== "Meta"
        )
          resetCompletion();
        return true;
      });
      const resize = () => {
        if (!element.clientWidth || !element.clientHeight) return;
        const fontSize = window.innerWidth <= 520 ? 15 : 18;
        if (term.options.fontSize !== fontSize)
          term.options.fontSize = fontSize;
        const size = fit.proposeDimensions();
        if (size && (size.cols !== term.cols || size.rows !== term.rows))
          term.resize(size.cols, size.rows);
      };
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      async function startTheme(command?: string) {
        // Drain the final write, then measure the command or reply on its first rendered frame.
        await new Promise<void>((resolve) => term.write("", resolve));
        // Parsing completion precedes the DOM renderer; wait for the submitted rows to paint.
        await new Promise<void>((resolve) => {
          const rendered = term.onRender(() => {
            rendered.dispose();
            resolve();
          });
          term.refresh(0, term.rows - 1);
        });
        if (disposed || !element) return;
        const rows = element.querySelector(".xterm-rows");
        if (!rows) return;
        const text = rows.textContent ?? "";
        const prefix = "mind < ";
        const lastReply = text.lastIndexOf(prefix);
        if (!command && lastReply < 0 && !text.trim()) return;
        const start = command
          ? text.lastIndexOf(command)
          : lastReply < 0
            ? 0
            : lastReply + prefix.length;
        const submitted = command ?? text.slice(start).trimEnd();
        if (start < 0 || !submitted) return;
        const walker = document.createTreeWalker(rows, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let node = walker.nextNode();
        let offset = 0;
        while (node) {
          const length = node.textContent?.length ?? 0;
          if (start >= offset && start < offset + length)
            range.setStart(node, start - offset);
          if (
            start + submitted.length > offset &&
            start + submitted.length <= offset + length
          ) {
            range.setEnd(node, start + submitted.length - offset);
            break;
          }
          offset += length;
          node = walker.nextNode();
        }
        const bounds =
          range.getClientRects()[0] ?? range.getBoundingClientRect();
        callbacks.current.onTheme({
          x: bounds.x + bounds.width / 2,
          y: bounds.y + bounds.height / 2,
        });
      }
      async function read(): Promise<void> {
        while (!disposed) {
          try {
            running = false;
            const line = mind
              ? echo.read("visitor > ", false)
              : echo.read(prompt(directory));
            for (const key of typeahead.splice(0)) term.input(key, true);
            const command = await line;
            resetCompletion();
            if (disposed || !element) return;
            if (!command.trim()) continue;
            running = true;
            if (mind) {
              if (
                command.trim().toLowerCase() === "exit" ||
                !(await mind.ask(command.trim()))
              ) {
                mind.stop();
                mind = undefined;
              } else if (!disposed && mind.themeRequested) {
                await startTheme();
              }
              continue;
            }
            recent.push(command);
            if (recent.length > 50) recent.shift();
            const result = await shell.request({
              kind: "run",
              line: command,
              columns: term.cols,
              rows: term.rows,
            });
            if (disposed) return;
            if (result.directory) directory = result.directory;
            if (result.action === "mind") {
              typeahead.length = 0;
              mind = new Mind(
                (value) => term.write(value),
                () => term.cols,
              );
              if (!(await mind.open())) {
                mind.stop();
                mind = undefined;
              }
            } else if (result.action === "clear") {
              // Erase after queued input redraws so the submitted command cannot reappear.
              term.write("\x1b[2J\x1b[3J\x1b[H");
            } else if (result.action === "theme") {
              await startTheme(command.trim());
            } else if (result.output) {
              echo.print(result.output);
              if (!result.output.endsWith("\n")) echo.println("");
            }
          } catch (reason) {
            if (disposed) return;
            console.error("Terminal session stopped.", reason);
            setError(
              "The terminal session stopped. Reload to start a new session.",
            );
            return;
          }
        }
      }
      void document.fonts.ready.then(() => {
        if (disposed) return;
        resize();
        // Initialize xterm's normal screen and inactive cursor without opening a touch keyboard.
        term.write("\x1b[?47l");
        element.dataset["ready"] = "true";
        void read();
        if (
          document.activeElement === document.body &&
          window.matchMedia("(pointer: fine)").matches
        )
          term.focus();
      });
      return () => {
        disposed = true;
        observer.disconnect();
        data.dispose();
        mind?.stop();
        shell.stop();
        term.dispose();
        terminal.current = null;
      };
    }, []);

    useEffect(() => {
      if (!terminal.current) return;
      terminal.current.options.theme = {
        background: palette.paper,
        foreground: palette.ink,
        brightBlack: palette === LIGHT_PALETTE ? "#000000" : palette.subtle,
        cursor: palette.ink,
        cursorAccent: palette.paper,
        selectionBackground: palette.selection,
      };
    }, [palette]);

    return (
      <section className={styles.terminal} aria-label="Interactive terminal">
        <div ref={host} className={styles.terminalEmulator} />
        {error && <p role="alert">{error}</p>}
      </section>
    );
  },
);
