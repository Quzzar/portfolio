import type { ChatEvent, ChatRequest } from "./aaron-context";

const unavailable =
  "WebGPU unavailable. Try a browser and device with WebGPU enabled.\n";
const failed =
  "Local model stopped. Check your connection and GPU memory, then retry with um.\n";
const clearBar = "\r\x1b[2K\x1b[?25h";

// A single worker owns the model and conversation for the lifetime of this prompt.
export class Mind {
  themeRequested = false;
  private worker?: Worker;
  private pending: ((success: boolean) => void) | undefined;
  private timer?: number;
  private loading = true;
  private filled = -1;
  private target = 0;
  private readonly track: string;
  private step: number | undefined;
  private readonly reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  private word = "";
  private column = 0;
  private readonly columns: () => number;
  private readonly write: (value: string) => void;

  constructor(write: (value: string) => void, columns: () => number) {
    this.columns = columns;
    // Keep the bar width stable for the entire download.
    const width = Math.min(25, Math.max(1, columns() - 3));
    const label = "releasing";
    const offset = Math.max(0, Math.floor((width - label.length) / 2));
    this.track = (" ".repeat(offset) + label).padEnd(width).slice(0, width);
    this.write = write;
  }

  open() {
    if (!navigator.gpu) {
      this.write(unavailable);
      return false;
    }
    this.write("\x1b[?25l");
    this.drawBar(0);
    try {
      this.worker = new Worker(new URL("./aaron.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      this.write(clearBar + failed);
      return false;
    }
    this.worker.onmessage = (event: MessageEvent<ChatEvent>) =>
      this.receive(event.data);
    this.worker.onerror = this.worker.onmessageerror = () => this.stop(failed);
    return this.request({ kind: "load" });
  }

  private drawBar(percent: number) {
    const width = this.track.length;
    this.target = Math.floor((percent * width) / 100);
    if (this.step !== undefined || this.filled === this.target) return;

    // Interpolate jumps in reported progress without running ahead of the worker.
    const advance = () => {
      this.filled = this.reducedMotion.matches
        ? this.target
        : Math.min(this.target, this.filled + 1);
      // Reverse the bar color to reveal the lettering as negative space.
      this.write(
        "\r[\x1b[90;7m" +
          this.track.slice(0, this.filled) +
          "\x1b[0m" +
          " ".repeat(width - this.filled) +
          "]",
      );
      if (this.filled < this.target) {
        this.step = window.setTimeout(advance, 24);
      } else if (this.filled === width) {
        this.step = window.setTimeout(() => {
          this.loading = false;
          this.write(clearBar);
          this.finish(true);
        }, 180);
      } else {
        this.step = undefined;
      }
    };
    advance();
  }

  ask(question: string) {
    this.themeRequested = false;
    if (question.length > 320) {
      this.write("320 characters max.\n");
      return true;
    }
    this.complete = false;
    this.nextLetter = 0;
    this.column = 6;
    this.write("mind <");
    return this.request({ kind: "ask", question });
  }

  private request(request: ChatRequest) {
    return new Promise<boolean>((resolve) => {
      this.pending = resolve;
      this.watch();
      this.worker?.postMessage(request);
    });
  }

  private watch() {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => this.stop("Model timed out. Type um to retry.\n"),
      120000,
    );
  }

  // Absorb uneven token bursts and release just enough text for each frame.
  private readonly letters: string[] = [];
  private frame: number | undefined;
  private nextLetter = 0;
  private complete = false;

  private paint = (now: number) => {
    this.frame = undefined;
    if (this.reducedMotion.matches) {
      this.write(this.letters.join(""));
      this.letters.length = 0;
    } else {
      // A slow GPU can pause between words. Never replay an idle gap in a burst.
      this.nextLetter = Math.max(this.nextLetter, now - 50);
      let visible = "";
      while (this.letters.length && now >= this.nextLetter) {
        visible += this.letters.shift();
        this.nextLetter += this.letters.length > 90 ? 13 : 23;
      }
      if (visible) this.write(visible);
    }
    if (this.letters.length) {
      this.frame = window.requestAnimationFrame(this.paint);
    } else if (this.complete) {
      this.write("\n");
      this.finish(true);
    }
  };

  private schedule() {
    if (this.frame !== undefined) return;
    this.nextLetter = Math.max(performance.now(), this.nextLetter);
    this.frame = window.requestAnimationFrame(this.paint);
  }

  // Buffer only the current word so narrow screens get readable replies.
  private stream(text: string) {
    for (const char of text) {
      if (char === "\n" || char === " ") {
        if (this.word) {
          this.word = this.word
            .replaceAll("**", "")
            .replace(/\[[^\]]*\]\((https?:\/\/[^)]+)\)/g, "$1");
          const width = this.columns();
          if (this.column && this.column + 1 + this.word.length > width) {
            this.letters.push("\n");
            this.column = 0;
          } else if (this.column) {
            this.letters.push(" ");
            this.column++;
          }
          this.letters.push(...this.word);
          this.column = (this.column + this.word.length) % width;
          this.word = "";
        }
        if (char === "\n") {
          this.letters.push("\n");
          this.column = 0;
        }
      } else if (char > " " && (char < "\x7f" || char > "\x9f")) {
        // Ignore terminal control characters in generated text.
        this.word += char;
      }
    }
  }

  private receive(event: ChatEvent) {
    if (!this.pending) return;
    this.watch();
    switch (event.kind) {
      case "unavailable":
        this.stop(unavailable);
        break;
      case "error":
        this.stop(failed);
        break;
      case "progress":
        this.drawBar(event.percent);
        break;
      case "ready":
        this.drawBar(100);
        break;
      case "text":
        this.stream(event.value);
        if (this.letters.length) this.schedule();
        break;
      case "done":
        this.themeRequested = event.theme === true;
        this.stream(" ");
        this.complete = true;
        this.schedule();
    }
  }

  private finish(success: boolean) {
    window.clearTimeout(this.timer);
    this.pending?.(success);
    this.pending = undefined;
  }

  cancelDownload() {
    if (this.loading) this.stop("cancelled\n");
  }

  stop(message = "") {
    window.clearTimeout(this.step);
    if (this.frame !== undefined) window.cancelAnimationFrame(this.frame);
    this.letters.length = 0;
    this.worker?.terminate();
    if (message) this.write((this.loading ? clearBar : "\n") + message);
    this.finish(false);
  }
}
