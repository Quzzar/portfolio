import { HOME, type Request, type Reply } from "./shell-protocol";
export { HOME, prompt } from "./shell-protocol";
/** One in-memory machine per tab. A blocked interpreter never owns the UI thread. */
export class Shell {
  private worker: Worker | undefined;
  private pending = new Map<number, (value: Reply) => void>();
  private sequence = 0;
  private start() {
    const worker = new Worker(new URL("./shell.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: { data: { id: number; reply: Reply } }) => {
      this.pending.get(data.id)?.(data.reply);
    };
    worker.onerror = () =>
      this.stop("Shell worker stopped. Temporary files were reset.");
    return worker;
  }
  request(request: Exclude<Request, { kind: "interrupt" }>): Promise<Reply> {
    const worker = (this.worker ??= this.start());
    const id = ++this.sequence;
    return new Promise((resolve) => {
      const timer = window.setTimeout(
        () => this.stop("Command timed out. Temporary files were reset."),
        15000,
      );
      this.pending.set(id, (value) => {
        window.clearTimeout(timer);
        this.pending.delete(id);
        resolve(value);
      });
      worker.postMessage({ id, request });
    });
  }
  interrupt() {
    this.worker?.postMessage({ request: { kind: "interrupt" } });
    const id = this.sequence;
    window.setTimeout(() => {
      if (this.pending.has(id))
        this.stop("^C\nShell restarted. Temporary files were reset.");
    }, 1500);
  }
  stop(message = "") {
    this.worker?.terminate();
    this.worker = undefined;
    for (const finish of this.pending.values())
      finish({ directory: HOME, output: message });
  }
}
