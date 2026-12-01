import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { mergeMemory, moveTranscripts, replaceCwd, rewriteTranscript } from "../relocate.js";

const FROM = "C:\\Work\\Old";
const TO = "D:\\Work\\New";
const LINE = "\n";
const HOUR_AGO = new Date(Date.now() - 3_600_000);
const line = (value: object): string => JSON.stringify(value);
const cwdPair = (cwd: string): string => `"cwd":${JSON.stringify(cwd)}`;

describe("replaceCwd", () => {
  it("changes only the cwd pairs, every other byte stays", () => {
    const text = [
      line({ type: "user", cwd: FROM, message: { content: `cd ${FROM} and "cwd":"x"` } }),
      line({ type: "assistant", message: { content: "…한글" } }),
      "",
    ].join(LINE);
    const out = replaceCwd(Buffer.from(text), FROM, TO).toString("utf8");
    expect(out).toBe(text.replace(cwdPair(FROM), cwdPair(TO)));
  });

  it("matches the drive letter in either case", () => {
    const text = line({ cwd: "c:\\Work\\Old" }) + LINE;
    expect(replaceCwd(Buffer.from(text), FROM, TO).toString("utf8")).toBe(line({ cwd: TO }) + LINE);
  });

  it("rewrites a last line that has no newline", () => {
    const text = line({ cwd: FROM });
    expect(replaceCwd(Buffer.from(text), FROM, TO).toString("utf8")).toBe(line({ cwd: TO }));
  });

  it("leaves a longer path that only starts the same", () => {
    const text = line({ cwd: `${FROM}2` });
    expect(replaceCwd(Buffer.from(text), FROM, TO).toString("utf8")).toBe(text);
  });
});

describe("rewriteTranscript", () => {
  it("writes the target with the source's mtime and leaves no temp file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hangar-relocate-"));
    const src = join(dir, "a.jsonl");
    writeFileSync(src, line({ cwd: FROM }) + LINE);
    utimesSync(src, HOUR_AGO, HOUR_AGO);
    const dst = join(dir, "b.jsonl");
    await rewriteTranscript(src, dst, FROM, TO);
    expect(readFileSync(dst, "utf8")).toBe(line({ cwd: TO }) + LINE);
    expect(Math.round(statSync(dst).mtimeMs / 1000)).toBe(Math.round(HOUR_AGO.getTime() / 1000));
    expect(readdirSync(dir).sort()).toEqual(["a.jsonl", "b.jsonl"]);
  });

  it("copies unchanged when the old path is unknown", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hangar-relocate-"));
    const src = join(dir, "a.jsonl");
    writeFileSync(src, line({ cwd: FROM }));
    await rewriteTranscript(src, join(dir, "b.jsonl"), null, TO);
    expect(readFileSync(join(dir, "b.jsonl"), "utf8")).toBe(line({ cwd: FROM }));
  });
});

/** Two project folders, the first holding `ids` with a sidecar folder each. */
function folders(ids: string[]): { fromDir: string; toDir: string } {
  const root = mkdtempSync(join(tmpdir(), "hangar-move-"));
  const fromDir = join(root, "from");
  const toDir = join(root, "to");
  mkdirSync(fromDir);
  for (const id of ids) {
    writeFileSync(join(fromDir, `${id}.jsonl`), line({ type: "user", cwd: FROM, sessionId: id }) + LINE);
    mkdirSync(join(fromDir, id));
    writeFileSync(join(fromDir, id, "custom-title.json"), JSON.stringify({ customTitle: id }));
  }
  return { fromDir, toDir };
}

describe("moveTranscripts", () => {
  it("moves each transcript and its folder, rewritten, and removes the originals", async () => {
    const { fromDir, toDir } = folders(["a", "b"]);
    const outcome = await moveTranscripts(["a", "b"], fromDir, toDir, FROM, TO);
    expect(outcome.leftovers).toEqual([]);
    expect(readFileSync(join(toDir, "b.jsonl"), "utf8")).toContain(cwdPair(TO));
    expect(existsSync(join(toDir, "a", "custom-title.json"))).toBe(true);
    expect(readdirSync(fromDir)).toEqual([]);
  });

  it("refuses an id already in the target and touches nothing", async () => {
    const { fromDir, toDir } = folders(["a"]);
    mkdirSync(toDir);
    writeFileSync(join(toDir, "a.jsonl"), "theirs");
    await expect(moveTranscripts(["a"], fromDir, toDir, FROM, TO)).rejects.toThrow(/already there/);
    expect(readFileSync(join(toDir, "a.jsonl"), "utf8")).toBe("theirs");
    expect(existsSync(join(fromDir, "a.jsonl"))).toBe(true);
  });

  it("keeps the originals and removes what it made when one fails part way", async () => {
    const { fromDir, toDir } = folders(["a"]);
    await expect(moveTranscripts(["a", "missing"], fromDir, toDir, FROM, TO)).rejects.toThrow();
    expect(existsSync(join(fromDir, "a.jsonl"))).toBe(true);
    expect(existsSync(toDir)).toBe(false);                            // a folder it made is not left empty
  });

  it("leaves a target folder that was there before a failure", async () => {
    const { fromDir, toDir } = folders(["a"]);
    mkdirSync(toDir);
    await expect(moveTranscripts(["a", "missing"], fromDir, toDir, FROM, TO)).rejects.toThrow();
    expect(readdirSync(toDir)).toEqual([]);
  });

  it("rewrites in place when both paths encode to the same folder", async () => {
    const { fromDir } = folders(["a"]);
    await moveTranscripts(["a"], fromDir, fromDir, FROM, TO);
    expect(readFileSync(join(fromDir, "a.jsonl"), "utf8")).toContain(cwdPair(TO));
    expect(existsSync(join(fromDir, "a", "custom-title.json"))).toBe(true);
  });

  // NTFS: a folder named in another letter case is the same folder, not a second one to move into.
  it.runIf(process.platform === "win32")("rewrites in place when the target is the same folder in another case", async () => {
    const { fromDir } = folders(["a"]);
    await moveTranscripts(["a"], fromDir, join(fromDir, "..", "FROM"), FROM, TO);
    expect(readFileSync(join(fromDir, "a.jsonl"), "utf8")).toContain(cwdPair(TO));
    expect(existsSync(join(fromDir, "a", "custom-title.json"))).toBe(true);
  });
});

describe("mergeMemory", () => {
  it("copies into a project that has no memory yet", async () => {
    const root = mkdtempSync(join(tmpdir(), "hangar-memory-"));
    mkdirSync(join(root, "from"));
    writeFileSync(join(root, "from", "MEMORY.md"), "old");
    await mergeMemory(join(root, "from"), join(root, "to"), "C--Old");
    expect(readFileSync(join(root, "to", "MEMORY.md"), "utf8")).toBe("old");
  });

  it("keeps the target's file on a clash and saves the old one beside it", async () => {
    const root = mkdtempSync(join(tmpdir(), "hangar-memory-"));
    mkdirSync(join(root, "from"));
    mkdirSync(join(root, "to"));
    writeFileSync(join(root, "from", "MEMORY.md"), "old");
    writeFileSync(join(root, "to", "MEMORY.md"), "theirs");
    await mergeMemory(join(root, "from"), join(root, "to"), "C--Old");
    expect(readFileSync(join(root, "to", "MEMORY.md"), "utf8")).toBe("theirs");
    expect(readFileSync(join(root, "to", "MEMORY.from-C--Old.md"), "utf8")).toBe("old");
  });

  it("never overwrites an earlier saved copy from the same project", async () => {
    const root = mkdtempSync(join(tmpdir(), "hangar-memory-"));
    mkdirSync(join(root, "from"));
    mkdirSync(join(root, "to"));
    writeFileSync(join(root, "to", "MEMORY.md"), "theirs");
    writeFileSync(join(root, "from", "MEMORY.md"), "first");
    await mergeMemory(join(root, "from"), join(root, "to"), "C--Old");
    writeFileSync(join(root, "from", "MEMORY.md"), "second");
    await mergeMemory(join(root, "from"), join(root, "to"), "C--Old");
    expect(readFileSync(join(root, "to", "MEMORY.from-C--Old.md"), "utf8")).toBe("first");
    expect(readFileSync(join(root, "to", "MEMORY.from-C--Old-2.md"), "utf8")).toBe("second");
  });

  it("does nothing when there is no memory to merge", async () => {
    const root = mkdtempSync(join(tmpdir(), "hangar-memory-"));
    await mergeMemory(join(root, "from"), join(root, "to"), "C--Old");
    expect(existsSync(join(root, "to"))).toBe(false);
  });
});
