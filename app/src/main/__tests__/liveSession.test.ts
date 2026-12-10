import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { helperExecutable, helperName } from "../helpers.js";
import { FOCUS_HELPER, FOCUS_SOURCE, focusSession, parseOutcome, stopFocusHelper } from "../liveSession.js";

describe("parseOutcome", () => {
  it("reads the helper's last line", () => {
    expect(parseOutcome('noise\n{"found":true,"owner":"WindowsTerminal","tab":true}\n'))
      .toEqual({ found: true, owner: "WindowsTerminal", tab: true });
  });

  it("a session with no window is not found", () => {
    expect(parseOutcome('{"found":false}')).toEqual({ found: false });
  });

  it("carries the helper's own error", () => {
    expect(parseOutcome('{"found":false,"error":"ElementNotAvailableException: gone"}'))
      .toEqual({ found: false, error: "ElementNotAvailableException: gone" });
  });

  it("says what it could not read", () => {
    expect(parseOutcome("").found).toBe(false);
    expect(parseOutcome("garbage").error).toMatch(/garbage/);
  });
});

describe("the helper's source", () => {
  it("is named by its hash, so a changed source is a new build", () => {
    expect(helperName(FOCUS_SOURCE, "focus")).toMatch(/^hangar-focus-[0-9a-f]{12}\.exe$/);
    expect(helperName(`${FOCUS_SOURCE} `, "focus")).not.toBe(helperName(FOCUS_SOURCE, "focus"));
  });

  it("stays within the C# 5 the framework compiler speaks: no interpolated strings, no ?., no => members", () => {
    expect(FOCUS_SOURCE).not.toMatch(/\$"|\?\.|\)\s*=>\s*[^{]/);
  });

  // The same expression as the helper's Strip(), so a change there shows up here.
  it("matches a tab by its title without Claude Code's spinner glyph", () => {
    const strip = (s: string): string => s.replace(/^[^\p{L}\p{N}\s]{1,2}\s+/u, "").trim();
    expect(strip("◑ Hangar Project")).toBe("Hangar Project");
    expect(strip("✳ ETG 문서 Alias 번호")).toBe("ETG 문서 Alias 번호");
    expect(strip("Claude")).toBe("Claude");
    expect(strip("pwsh")).toBe("pwsh");
    expect(FOCUS_SOURCE).toContain(String.raw`@"^[^\p{L}\p{N}\s]{1,2}\s+"`);
  });
});

/**
 * The real thing, on Windows: the source compiles with the framework's C# compiler, and the program
 * keeps answering, one line each, a pid that names no process. A real session's pid would raise the
 * terminal of whoever runs the tests.
 */
describe.runIf(process.platform === "win32")("the compiled helper", () => {
  it("builds, and answers one ask after another", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hangar-focus-test-"));
    const exe = await helperExecutable(dir, FOCUS_HELPER);
    expect(exe, "compiled").toBeTruthy();
    try {
      const nobody = 2 ** 22 + 12345;               // above any pid Windows hands out
      for (let i = 0; i < 3; i += 1) expect(await focusSession(nobody, dir)).toEqual({ found: false });
    } finally {
      stopFocusHelper();
    }
  }, { timeout: 90_000, retry: 1 });   // a full parallel run can hold a fresh exe past the helper's timeout
});
