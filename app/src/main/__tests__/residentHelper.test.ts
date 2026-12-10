import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";

import { ResidentHelper, type LineProcess } from "../residentHelper.js";

/** A helper in memory: answers each line with `answer(line)`, or not at all when that is null. */
function fakeHelper(answer: (line: string) => string | null, pid = 42): LineProcess & { stdout: PassThrough; asked: string[]; ended: boolean; killed: boolean } {
  const events = new EventEmitter();
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const fake = {
    pid, stdin, stdout, asked: [] as string[], ended: false, killed: false,
    kill() { fake.killed = true; events.emit("exit"); },
    once(event: "exit" | "error", listener: () => void) { events.once(event, listener); return fake; },
  };
  let pending = "";
  stdin.on("data", (chunk) => {
    pending += String(chunk);
    for (let end = pending.indexOf("\n"); end >= 0; end = pending.indexOf("\n")) {
      const line = pending.slice(0, end);
      pending = pending.slice(end + 1);
      fake.asked.push(line);
      const reply = answer(line);
      if (reply !== null) stdout.write(`${reply}\n`);
    }
  });
  stdin.on("end", () => { fake.ended = true; events.emit("exit"); });
  return fake;
}

const TIMING = { idleMs: 60_000, answerMs: 200 };

describe("ResidentHelper", () => {
  it("starts the helper once and keeps asking the same one", async () => {
    const helper = fakeHelper((line) => `got ${line}`);
    const launch = vi.fn(async () => helper);
    const resident = new ResidentHelper(launch, TIMING);
    expect(await resident.ask("1")).toBe("got 1");
    expect(await resident.ask("2")).toBe("got 2");
    expect(launch).toHaveBeenCalledTimes(1);
    resident.stop();
  });

  it("answers in the order asked when asked at once", async () => {
    const resident = new ResidentHelper(async () => fakeHelper((line) => `got ${line}`), TIMING);
    expect(await Promise.all([resident.ask("a"), resident.ask("b"), resident.ask("c")])).toEqual(["got a", "got b", "got c"]);
    resident.stop();
  });

  it("hands over the helper's pid just before each ask", async () => {
    const resident = new ResidentHelper(async () => fakeHelper((line) => line, 77), TIMING);
    const before = vi.fn();
    await resident.ask("x", before);
    expect(before).toHaveBeenCalledWith(77);
    resident.stop();
  });

  it("ends a helper that does not answer in time, and starts a new one for the next ask", async () => {
    const silent = fakeHelper(() => null);
    const working = fakeHelper((line) => `got ${line}`);
    const launch = vi.fn().mockResolvedValueOnce(silent).mockResolvedValueOnce(working);
    const resident = new ResidentHelper(launch, TIMING);
    expect(await resident.ask("1")).toBeNull();
    expect(silent.killed).toBe(true);
    expect(await resident.ask("2")).toBe("got 2");
    resident.stop();
  });

  it("starts again after the helper exits on its own", async () => {
    const first = fakeHelper((line) => line);
    const launch = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(fakeHelper((line) => `again ${line}`));
    const resident = new ResidentHelper(launch, TIMING);
    await resident.ask("1");
    first.kill();
    expect(await resident.ask("2")).toBe("again 2");
    resident.stop();
  });

  it("is null when the helper cannot be started", async () => {
    const resident = new ResidentHelper(async () => null, TIMING);
    expect(await resident.ask("1")).toBeNull();
  });

  it("lets the helper go after the quiet time, and starts it again on the next ask", async () => {
    vi.useFakeTimers();
    try {
      const first = fakeHelper((line) => line);
      const launch = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(fakeHelper((line) => line));
      const resident = new ResidentHelper(launch, { idleMs: 1000, answerMs: 500 });
      await resident.ask("1");
      vi.advanceTimersByTime(999);
      expect(first.stdin.writableEnded).toBe(false);
      vi.advanceTimersByTime(1);
      expect(first.stdin.writableEnded).toBe(true);
      await resident.ask("2");
      expect(launch).toHaveBeenCalledTimes(2);
      resident.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("an answer split across reads is still one answer", async () => {
    const helper = fakeHelper(() => null);
    helper.stdin.on("data", () => { helper.stdout.write('{"found":'); setTimeout(() => helper.stdout.write("true}\n"), 5); });
    const resident = new ResidentHelper(async () => helper, TIMING);
    expect(await resident.ask("1")).toBe('{"found":true}');
    resident.stop();
  });
});
