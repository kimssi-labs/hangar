/**
 * The background work a running session is still waiting on: the shells it left running and the
 * monitors it is watching, which Claude Code's footer counts as "3 shells, 4 monitors".
 *
 * The registry does not say; the transcript does. A shell started in the background leaves a tool
 * result with `backgroundTaskId`, a monitor one with `taskId` and `timeoutMs`; either ends with a
 * `<task-notification>` that carries a `<status>` (a monitor's events carry none), or with TaskStop's
 * "Successfully stopped task: <id>". A session that finished its turn with work like that still
 * running is not done: it is woken again when the work ends.
 *
 * Transcripts reach hundreds of megabytes, so each is read from where the last read stopped, and the
 * first read takes only its last FIRST_READ_BYTES.
 */
import { parseJsonl } from "./json.js";

/** How much of a transcript is read the first time it is seen running. */
export const FIRST_READ_BYTES = 4 * 1024 * 1024;

export interface BackgroundCount {
  shells: number;
  monitors: number;
}

interface OpenTask {
  kind: "shell" | "monitor";
  /** When a monitor stops on its own (epoch ms); a shell runs until it ends. */
  until: number;
}

interface Tracked {
  /** Where the next read starts: just past the last whole line read. */
  offset: number;
  open: Map<string, OpenTask>;
}

interface Entry {
  timestamp?: string;
  toolUseResult?: { backgroundTaskId?: unknown; taskId?: unknown; timeoutMs?: unknown; persistent?: unknown; message?: unknown };
}

/** Reads `length` bytes of `file` from `position`. */
export type ReadBytes = (file: string, position: number, length: number) => Buffer;

const STOPPED = /^Successfully stopped task: ([\w-]+)/;
/** A line naming none of these can neither start nor end a task: most lines, left unparsed. */
const MENTIONS = ["backgroundTaskId", "taskId", "task-notification", "Successfully stopped task"];
/** A notification's task id, when the notification ends the task: the events between carry no status. */
const ENDED = /<task-id>([\w-]+)<\/task-id>(?:(?!<\/task-notification>).)*?<status>/g;
const NEWLINE = 0x0a;

/** One line of a transcript, applied to the tasks open so far. Tasks started before `since` are not this process's. */
export function applyLine(open: Map<string, OpenTask>, line: string, since: number): void {
  if (!MENTIONS.some((word) => line.includes(word))) return;
  const [entry] = parseJsonl<Entry>(line);
  if (!entry) return;
  const result = entry.toolUseResult;
  if (result) {
    // A tool's own result: a task started or stopped. Its text is the tool's output, which may quote
    // a notification without being one.
    const at = Date.parse(entry.timestamp ?? "") || 0;
    if (at < since) return;
    if (typeof result.backgroundTaskId === "string") open.set(result.backgroundTaskId, { kind: "shell", until: Infinity });
    if (typeof result.taskId === "string" && typeof result.timeoutMs === "number") {
      open.set(result.taskId, { kind: "monitor", until: result.persistent === true ? Infinity : at + result.timeoutMs });
    }
    const stopped = typeof result.message === "string" ? STOPPED.exec(result.message) : null;
    if (stopped?.[1]) open.delete(stopped[1]);
    return;
  }
  for (const match of line.matchAll(ENDED)) if (match[1]) open.delete(match[1]);
}

export class BackgroundTasks {
  private files = new Map<string, Tracked>();

  constructor(private readonly read: ReadBytes) {}

  /**
   * The tasks `file` still has running: `size` is its length now, `since` when the process writing
   * it started (a resumed session's earlier tasks ended with the process that ran them).
   *
   * ponytail: a task started before the first read's window, or before a /clear moved the session
   * into a new transcript, is not seen. Read back further, or follow the /clear chain, if that shows.
   */
  count(file: string, size: number, since: number, now: number): BackgroundCount {
    let tracked = this.files.get(file);
    // A transcript new to this, rewritten shorter, or grown by more than a first read while the scans
    // were paused (a hidden window) is read afresh from its end.
    if (!tracked || size < tracked.offset || size - tracked.offset > FIRST_READ_BYTES) {
      tracked = { offset: Math.max(0, size - FIRST_READ_BYTES), open: new Map() };
      this.files.set(file, tracked);
      this.advance(file, tracked, size, tracked.offset > 0, since);
    } else if (size > tracked.offset) {
      this.advance(file, tracked, size, false, since);
    }
    const counted: BackgroundCount = { shells: 0, monitors: 0 };
    for (const task of tracked.open.values()) {
      if (task.until <= now) continue;
      if (task.kind === "shell") counted.shells += 1;
      else counted.monitors += 1;
    }
    return counted;
  }

  /** Forget every transcript not in `files`: they stopped running. */
  keepOnly(files: Set<string>): void {
    for (const file of this.files.keys()) if (!files.has(file)) this.files.delete(file);
  }

  /** Read on to the last whole line; a line cut by the window's start is skipped. */
  private advance(file: string, tracked: Tracked, size: number, cutStart: boolean, since: number): void {
    let chunk: Buffer;
    try {
      chunk = this.read(file, tracked.offset, size - tracked.offset);
    } catch {
      return;
    }
    const last = chunk.lastIndexOf(NEWLINE);
    if (last < 0) return;
    const first = cutStart ? chunk.indexOf(NEWLINE) + 1 : 0;
    if (first <= last) {
      for (const line of chunk.subarray(first, last).toString("utf8").split("\n")) applyLine(tracked.open, line, since);
    }
    tracked.offset += last + 1;
  }
}
