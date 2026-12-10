/**
 * Core: the sessions running right now, across every project, the one that needs the person first.
 */
import { describe, expect, it } from "vitest";

import { askingCount, liveBoard } from "../liveBoard.js";
import type { ProjectInfo, SessionInfo } from "../types.js";

function session(id: string, title: string, live: boolean, status: string | null, headless = false, shells = 0): SessionInfo {
  return {
    id, file: `${id}.jsonl`, title, named: false, prompt: title, startedAt: 0, modifiedAt: 0, bytes: 0,
    live, pid: live ? 1000 : null, status, background: live ? { shells, monitors: 0 } : null,
    pinned: false, continues: 0, folded: [], headless,
  };
}

function project(name: string, sessions: SessionInfo[]): ProjectInfo {
  return { dir: `C--${name}`, cwd: `C:/${name}`, name, alias: null, sessions } as ProjectInfo;
}

describe("liveBoard", () => {
  const projects = [
    project("beta", [session("b1", "build", true, "busy"), session("b2", "review", true, "waiting")]),
    project("alpha", [session("a1", "docs", true, "idle"), session("a2", "old", false, null), session("a3", "ask", true, "waiting")]),
    project("gamma", [session("g1", "sdk run", true, "busy", true)]),
  ];

  it("puts the sessions asking something first, then the finished ones, then those answering", () => {
    expect(liveBoard(projects).map((entry) => entry.session.id)).toEqual(["a3", "b2", "a1", "b1"]);
  });

  it("puts a finished session still waiting on background work after the finished ones, before those answering", () => {
    const waiting = [project("p", [session("w", "work", true, "busy"), session("b", "bg", true, "idle", false, 3),
      session("d", "done", true, "idle")])];
    expect(liveBoard(waiting).map((entry) => entry.session.id)).toEqual(["d", "b", "w"]);
  });

  it("orders within a state by project, then by name", () => {
    const tied = [project("b", [session("x", "zeta", true, "idle"), session("y", "alpha", true, "idle")]),
      project("a", [session("z", "mid", true, "idle")])];
    expect(liveBoard(tied).map((entry) => entry.session.title)).toEqual(["mid", "alpha", "zeta"]);
  });

  it("leaves out what is not running, and the windowless runs", () => {
    const ids = liveBoard(projects).map((entry) => entry.session.id);
    expect(ids).not.toContain("a2");
    expect(ids).not.toContain("g1");
  });

  it("carries the project each session belongs to", () => {
    expect(liveBoard(projects)[0]?.project.name).toBe("alpha");
  });
});

describe("askingCount", () => {
  it("counts the sessions waiting for an answer from the person", () => {
    const projects = [project("p", [session("1", "a", true, "waiting"), session("2", "b", true, "waiting"), session("3", "c", true, "idle")])];
    expect(askingCount(liveBoard(projects))).toBe(2);
    expect(askingCount([])).toBe(0);
  });
});
