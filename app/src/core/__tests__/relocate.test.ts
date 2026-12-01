import { mkdtempSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { replaceCwd, rewriteTranscript } from "../relocate.js";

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
