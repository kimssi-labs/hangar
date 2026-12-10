/**
 * Backend: the session terminals that go down with Hangar and come back with it.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { TERMINAL_HOSTS } from "../../core/clipboardRules.js";
import { helperExecutable } from "../helpers.js";
import { nativeMoves, parseAnswer, parseWindows, runHelper, TERMINALS_HELPER, TERMINALS_SOURCE, TerminalWindows, type WindowMoves } from "../terminalWindows.js";

/** A helper that answers from a script, and remembers what it was asked. */
function fakeHelper(answers: string[]): { calls: string[][]; run: (args: string[]) => Promise<string> } {
  const calls: string[][] = [];
  return {
    calls,
    run: async (args) => {
      calls.push(args);
      return answers.shift() ?? "";
    },
  };
}

describe("parseWindows", () => {
  it("reads the windows from the helper's last line", () => {
    expect(parseWindows('noise\r\n{"windows":[1118282,68226]}')).toEqual([1118282, 68226]);
    expect(parseWindows('{"windows":[]}')).toEqual([]);
  });

  it("answers nothing for output it does not recognise", () => {
    expect(parseWindows("")).toEqual([]);
    expect(parseWindows("not json")).toEqual([]);
    expect(parseWindows('{"windows":["7",-1,0,1.5]}')).toEqual([]);
  });
});

describe("TerminalWindows, through the helper alone", () => {
  it("brings back exactly the windows it took down, once", async () => {
    const helper = fakeHelper(['{"windows":[11,22]}', '{"windows":[11,22]}']);
    const terminals = new TerminalWindows(helper.run, null);
    await terminals.minimize([100, 200]);
    await terminals.restore();
    await terminals.restore();                      // nothing held any more: the helper is not asked
    expect(helper.calls).toEqual([["minimize", "100", "200"], ["restore", "11", "22"]]);
  });

  it("asks nothing when no session runs in a terminal", async () => {
    const helper = fakeHelper([]);
    const terminals = new TerminalWindows(helper.run, null);
    await terminals.minimize([]);
    await terminals.restore();
    expect(helper.calls).toEqual([]);
  });

  it("keeps one list across two minimises, without repeats", async () => {
    const helper = fakeHelper(['{"windows":[11]}', '{"windows":[11,33]}', ""]);
    const terminals = new TerminalWindows(helper.run, null);
    await terminals.minimize([100]);
    await terminals.minimize([100, 300]);
    await terminals.restore();
    expect(helper.calls.at(-1)).toEqual(["restore", "11", "33"]);
  });

  it("runs one helper at a time, in the order asked: a quick restore waits for the minimise", async () => {
    const calls: string[] = [];
    let release: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => { release = resolve; });
    const terminals = new TerminalWindows(async (args) => {
      calls.push(`${args[0]} start`);
      if (args[0] === "minimize") await slow;
      calls.push(`${args[0]} end`);
      return '{"windows":[11]}';
    }, null);
    const down = terminals.minimize([100]);
    const up = terminals.restore();
    release();
    await Promise.all([down, up]);
    expect(calls).toEqual(["minimize start", "minimize end", "restore start", "restore end"]);
  });

  it("survives a helper that fails, and goes on with the next request", async () => {
    let first = true;
    const asked: string[][] = [];
    const terminals = new TerminalWindows(async (args) => {
      asked.push(args);
      if (first) {
        first = false;
        throw new Error("helper broke");
      }
      return '{"windows":[44]}';
    }, null);
    await terminals.minimize([100]);
    await terminals.minimize([200]);
    await terminals.restore();
    expect(asked.at(-1)).toEqual(["restore", "44"]);
  });
});

/** Window moves in memory: which windows are terminals, which are down, and what was done. */
function fakeMoves(terminals: number[]): WindowMoves & { done: string[]; iconic: Set<number> } {
  const iconic = new Set<number>();
  const done: string[] = [];
  return {
    done,
    iconic,
    minimize(window) {
      if (!terminals.includes(window) || iconic.has(window)) return false;
      iconic.add(window);
      done.push(`min ${window}`);
      return true;
    },
    restore(window) {
      if (!iconic.delete(window)) return;
      done.push(`up ${window}`);
    },
  };
}

describe("TerminalWindows, moving windows itself", () => {
  it("takes down the windows the sessions were last found in before the helper answers", async () => {
    const helper = fakeHelper(['{"windows":[],"found":[[100,11],[200,22]]}', '{"windows":[],"found":[[100,11],[200,22]]}']);
    const moves = fakeMoves([11, 22]);
    const terminals = new TerminalWindows(helper.run, moves);
    await terminals.learn([100, 200]);
    const down = terminals.minimize([100, 200]);
    expect(moves.done, "at once, not after the helper").toEqual(["min 11", "min 22"]);
    await down;
    terminals.restore();
    expect(moves.done.slice(2), "back at once, in the opposite order").toEqual(["up 22", "up 11"]);
    expect(helper.calls.map((args) => args[0])).toEqual(["find", "minimize"]);
  });

  it("takes down what the helper finds besides, and learns where each session is now", async () => {
    const helper = fakeHelper(['{"windows":[33],"found":[[100,11],[300,33]]}', '{"windows":[],"found":[]}']);
    const moves = fakeMoves([11, 33]);
    const terminals = new TerminalWindows(helper.run, moves);
    await terminals.minimize([100, 300]);         // nothing known yet: the helper does it all
    terminals.restore();
    expect(moves.done).toEqual([]);                // the helper's own minimise is not this fake's
    moves.iconic.add(33);
    await terminals.minimize([100, 300]);
    expect(moves.done[0], "the window learned last time went down at once").toBe("min 11");
  });

  it("brings back what the helper took down after the window was already back", async () => {
    let answer: (text: string) => void = () => undefined;
    const pending = new Promise<string>((resolve) => { answer = resolve; });
    const moves = fakeMoves([11, 44]);
    const terminals = new TerminalWindows(() => pending, moves);
    const down = terminals.minimize([100]);
    terminals.restore();                           // back before the helper answered
    moves.iconic.add(44);                          // the helper minimised a window of its own finding
    answer('{"windows":[44],"found":[[100,44]]}');
    await down;
    expect(moves.done).toEqual(["up 44"]);
  });

  it("asks nothing and moves nothing when no session runs in a terminal", async () => {
    const helper = fakeHelper([]);
    const moves = fakeMoves([11]);
    const terminals = new TerminalWindows(helper.run, moves);
    await terminals.minimize([]);
    await terminals.restore();
    expect(helper.calls).toEqual([]);
    expect(moves.done).toEqual([]);
  });
});

describe("parseAnswer", () => {
  it("reads which window each session was found in", () => {
    expect([...parseAnswer('{"windows":[11],"found":[[100,11],[200,22]]}').found]).toEqual([[100, 11], [200, 22]]);
    expect(parseAnswer('{"windows":[],"found":[[100,0],["1",2],[3]]}').found.size).toBe(0);
    expect(parseAnswer("garbage")).toEqual({ windows: [], found: new Map() });
  });
});

describe("the helper's source", () => {
  it("knows every terminal the clipboard rules know, by process name", () => {
    for (const host of TERMINAL_HOSTS) expect(TERMINALS_SOURCE).toContain(`"${host.replace(/\.exe$/i, "").toLowerCase()}"`);
  });

  it("stays within the C# 5 the framework compiler speaks: no interpolated strings, no ?., no => members", () => {
    expect(TERMINALS_SOURCE).not.toMatch(/\$"|\?\.|\)\s*=>\s*[^{]/);
  });
});

/**
 * The real thing, on Windows: the source compiles and runs. Only pids and handles that name nothing
 * are passed — the test process's own console may be a terminal someone is working in.
 */
describe.runIf(process.platform === "win32")("the compiled helper", () => {
  it("builds, and touches nothing when nothing matches", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hangar-terminals-test-"));
    expect(await helperExecutable(dir, TERMINALS_HELPER), "compiled").toBeTruthy();
    const nobody = String(2 ** 22 + 12345);
    expect(parseWindows(await runHelper(dir, ["minimize", nobody]))).toEqual([]);
    expect(await runHelper(dir, ["restore", "1"])).toContain('"windows":[]');
    expect(await runHelper(dir, ["find", nobody])).toContain('"found":[]');
  }, { timeout: 90_000, retry: 1 });   // a full parallel run can hold a fresh exe past the helper's timeout
});

describe.runIf(process.platform === "win32")("the moves through user32", () => {
  it("load, and leave alone a handle that is no window", () => {
    const moves = nativeMoves();
    expect(moves, "bound").not.toBeNull();
    expect(moves?.minimize(2 ** 30 + 4)).toBe(false);
    expect(() => moves?.restore(2 ** 30 + 4)).not.toThrow();
  });
});
