/**
 * A helper program kept running between asks, one line in and one line out.
 *
 * Starting a process is what a double-click waits on: on a desk with a security agent every start
 * costs 0.4 to 1.5 s, an empty .NET program included, while the work itself takes tens of
 * milliseconds. So the helper is started on the first ask, answers the ones that follow at once, and
 * is let go after IDLE of quiet: nothing stays running when nobody is switching between sessions.
 */
import type { Readable, Writable } from "node:stream";

/** What is needed of the running helper: a child process, or a pair of streams in a test. */
export interface LineProcess {
  readonly pid?: number;
  readonly stdin: Writable;
  readonly stdout: Readable;
  kill(): void;
  once(event: "exit" | "error", listener: () => void): unknown;
}

export interface ResidentTiming {
  /** Quiet this long after an answer, the helper is let go. */
  idleMs: number;
  /** An answer this late counts as none, and the helper is ended. */
  answerMs: number;
}

export class ResidentHelper {
  private child: LineProcess | null = null;
  private buffer = "";
  private waiter: ((answer: string | null) => void) | null = null;
  private idle: ReturnType<typeof setTimeout> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly launch: () => Promise<LineProcess | null>,
    private readonly timing: ResidentTiming,
  ) {}

  /**
   * Send `line`, get the helper's answer; null when it could not be started or did not answer.
   * One ask at a time, in the order asked. `before` gets the helper's pid just before it is asked.
   */
  ask(line: string, before?: (pid: number) => void): Promise<string | null> {
    const turn = this.queue.then(() => this.exchange(line, before));
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  /** Let the helper go: its input ends, and it exits on its own. */
  stop(): void {
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
    this.child?.stdin.end();
    this.child = null;
  }

  private async exchange(line: string, before?: (pid: number) => void): Promise<string | null> {
    if (this.idle) clearTimeout(this.idle);
    const child = this.child ?? await this.open();
    if (!child) return null;
    if (child.pid) before?.(child.pid);
    const answer = await this.reply(child, line);
    if (answer === null) {
      if (this.child === child) this.child = null;
      child.kill();
    } else {
      this.idle = setTimeout(() => this.stop(), this.timing.idleMs);
      this.idle.unref?.();
    }
    return answer;
  }

  private async open(): Promise<LineProcess | null> {
    const child = await this.launch();
    if (!child) return null;
    this.child = child;
    this.buffer = "";
    const gone = (): void => {
      if (this.child === child) this.child = null;
      this.waiter?.(null);
    };
    child.once("exit", gone);
    child.once("error", gone);
    child.stdin.on("error", () => undefined);       // a write to a helper that just died: its exit says so
    child.stdout.on("data", (chunk: Buffer | string) => {
      this.buffer += String(chunk);
      const end = this.buffer.indexOf("\n");
      if (end < 0) return;
      const answer = this.buffer.slice(0, end).trim();
      this.buffer = this.buffer.slice(end + 1);
      this.waiter?.(answer);
    });
    return child;
  }

  private reply(child: LineProcess, line: string): Promise<string | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(null), this.timing.answerMs);
      const finish = (answer: string | null): void => {
        clearTimeout(timer);
        this.waiter = null;
        resolve(answer);
      };
      this.waiter = finish;
      child.stdin.write(`${line}\n`);
    });
  }
}
