/**
 * Core: what a session row shows about itself.
 *
 * Claude Code writes the state into its registry entry; measured on this machine, all three of
 * "busy", "waiting" and "idle" appear in `sessions/<pid>.json`.
 */
import { describe, expect, it } from "vitest";

import { projectState, sessionMark, statusLabel } from "../sessionMark.js";

describe("sessionMark", () => {
  it("is working while the session is answering", () => {
    expect(sessionMark(true, "busy")).toBe("working");
  });

  it("tells a session asking the person something from one that has finished", () => {
    expect(sessionMark(true, "waiting")).toBe("asking");
    expect(sessionMark(true, "idle")).toBe("done");
    expect(sessionMark(true, null)).toBe("done");       // running, and saying nothing about itself
    expect(sessionMark(true, "compacting")).toBe("done");
  });

  it("is background for a finished turn that left shells or monitors running", () => {
    expect(sessionMark(true, "idle", { shells: 3, monitors: 0 })).toBe("background");
    expect(sessionMark(true, "idle", { shells: 0, monitors: 4 })).toBe("background");
    expect(sessionMark(true, "idle", { shells: 0, monitors: 0 })).toBe("done");
    expect(sessionMark(true, "busy", { shells: 1, monitors: 0 })).toBe("working");    // still answering
    expect(sessionMark(true, "waiting", { shells: 1, monitors: 0 })).toBe("asking"); // the question comes first
    expect(sessionMark(false, null, { shells: 1, monitors: 0 })).toBeNull();
  });

  it("is nothing at all for a session that is not running", () => {
    expect(sessionMark(false, "busy")).toBeNull();
    expect(sessionMark(false, null)).toBeNull();
  });
});

describe("statusLabel", () => {
  it("is the state Claude Code reported, in its own words", () => {
    expect(statusLabel(true, "busy")).toBe("busy");
    expect(statusLabel(true, "waiting")).toBe("waiting");
    expect(statusLabel(true, "idle")).toBe("idle");
  });

  it("calls a session that is not running closed, and one that says nothing idle", () => {
    expect(statusLabel(false, "busy")).toBe("closed");
    expect(statusLabel(false, null)).toBe("closed");
    expect(statusLabel(true, null)).toBe("idle");
    expect(statusLabel(true, "  ")).toBe("idle");
  });

  it("says background for a finished turn with work still running", () => {
    expect(statusLabel(true, "idle", { shells: 1, monitors: 2 })).toBe("background");
    expect(statusLabel(true, "idle", { shells: 0, monitors: 0 })).toBe("idle");
  });

  it("passes a state it has not seen before straight through", () => {
    expect(statusLabel(true, "compacting")).toBe("compacting");
  });
});

describe("projectState", () => {
  const session = (live: boolean, status: string | null) => ({ live, status });

  it("is the busiest thing happening in the project", () => {
    expect(projectState([session(true, "idle"), session(true, "busy")])).toBe("busy");
    expect(projectState([session(true, "idle"), session(true, "waiting")])).toBe("waiting");
    expect(projectState([session(true, "idle"), session(false, "busy")])).toBe("idle");
  });

  it("is closed when nothing in it is running", () => {
    expect(projectState([session(false, "busy"), session(false, null)])).toBe("closed");
    expect(projectState([])).toBe("closed");
  });
});
