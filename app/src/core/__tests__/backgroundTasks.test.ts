/**
 * Core: the shells and monitors a running session still waits on, read from its transcript.
 */
import { describe, expect, it } from "vitest";

import { BackgroundTasks, FIRST_READ_BYTES } from "../backgroundTasks.js";

const T0 = Date.parse("2026-12-10T01:00:00.000Z");
const at = (seconds: number): string => new Date(T0 + seconds * 1000).toISOString();

const shell = (id: string, seconds = 0): string =>
  JSON.stringify({ type: "user", timestamp: at(seconds), toolUseResult: { stdout: "", backgroundTaskId: id } });
const monitor = (id: string, timeoutMs: number, seconds = 0): string =>
  JSON.stringify({ type: "user", timestamp: at(seconds), toolUseResult: { taskId: id, timeoutMs, persistent: false } });
const stopped = (id: string, seconds = 0): string =>
  JSON.stringify({ type: "user", timestamp: at(seconds), toolUseResult: { message: `Successfully stopped task: ${id} (sleep 40)` } });
const notice = (id: string, status: string | null): string => JSON.stringify({
  type: "user",
  message: { role: "user", content: `<task-notification>\n<task-id>${id}</task-id>\n${status ? `<status>${status}</status>\n` : ""}<summary>x</summary>\n</task-notification>` },
});

/** A transcript in memory that can be appended to, read the way the store reads files. */
function transcript(lines: string[] = []) {
  let text = lines.map((line) => `${line}\n`).join("");
  return {
    append(...more: string[]) { text += more.map((line) => `${line}\n`).join(""); },
    appendRaw(raw: string) { text += raw; },
    get size() { return Buffer.byteLength(text); },
    read: (_file: string, position: number, length: number) => Buffer.from(text).subarray(position, position + length),
  };
}

describe("BackgroundTasks", () => {
  it("counts the shells and monitors started and not ended", () => {
    const file = transcript([shell("s1"), shell("s2"), monitor("m1", 600_000), notice("s2", "completed")]);
    expect(new BackgroundTasks(file.read).count("t", file.size, 0, T0)).toEqual({ shells: 1, monitors: 1 });
  });

  it("a monitor's events do not end it; its last notice, a stop, or its timeout does", () => {
    const file = transcript([monitor("m1", 600_000), monitor("m2", 600_000), monitor("m3", 1000), notice("m1", null)]);
    const tasks = new BackgroundTasks(file.read);
    expect(tasks.count("t", file.size, 0, T0).monitors).toBe(3);
    expect(tasks.count("t", file.size, 0, T0 + 2000).monitors).toBe(2);
    file.append(notice("m1", "completed"), stopped("m2"));
    expect(tasks.count("t", file.size, 0, T0 + 2000)).toEqual({ shells: 0, monitors: 0 });
  });

  it("reads only what was appended since, and a line not finished yet on the next read", () => {
    const file = transcript([shell("s1")]);
    const tasks = new BackgroundTasks(file.read);
    expect(tasks.count("t", file.size, 0, T0).shells).toBe(1);
    const half = notice("s1", "failed");
    file.appendRaw(half.slice(0, 20));
    expect(tasks.count("t", file.size, 0, T0).shells).toBe(1);
    file.appendRaw(`${half.slice(20)}\n`);
    expect(tasks.count("t", file.size, 0, T0).shells).toBe(0);
  });

  it("leaves out what an earlier process started: a resumed session's tasks ended with it", () => {
    const file = transcript([shell("old", 0), shell("new", 120)]);
    expect(new BackgroundTasks(file.read).count("t", file.size, T0 + 60_000, T0 + 200_000).shells).toBe(1);
  });

  it("a tool's output quoting a notification ends nothing", () => {
    const quoted = JSON.stringify({ type: "user", timestamp: at(1), toolUseResult: { stdout: "<task-id>s1</task-id>\\n<status>completed</status>" } });
    const file = transcript([shell("s1"), quoted]);
    expect(new BackgroundTasks(file.read).count("t", file.size, 0, T0).shells).toBe(1);
  });

  it("the first read takes only the end of a long transcript, from a whole line", () => {
    const filler = JSON.stringify({ type: "assistant", text: "x".repeat(1000) });
    const lines = [shell("far")];
    while (lines.length * filler.length < FIRST_READ_BYTES + 10_000) lines.push(filler);
    lines.push(shell("near"));
    const file = transcript(lines);
    expect(new BackgroundTasks(file.read).count("t", file.size, 0, T0).shells).toBe(1);
  });

  it("forgets the transcripts that stopped running", () => {
    const file = transcript([shell("s1")]);
    let reads = 0;
    const tasks = new BackgroundTasks((f, p, l) => { reads += 1; return file.read(f, p, l); });
    tasks.count("t", file.size, 0, T0);
    tasks.keepOnly(new Set());
    tasks.count("t", file.size, 0, T0);
    expect(reads).toBe(2);
  });
});
