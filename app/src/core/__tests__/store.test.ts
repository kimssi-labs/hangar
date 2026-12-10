import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

import { ConfigStore } from "../config.js";
import { encodeProjectPath } from "../paths.js";
import { NO_NAME_YET, Store } from "../store.js";

/** Fixed times, so "which is newer" is never decided by how fast the test happened to run. */
const NOW = new Date();
const MINUTE_AGO = new Date(NOW.getTime() - 60_000);
const HOUR_AGO = new Date(NOW.getTime() - 3_600_000);

/** A throwaway ~/.claude with one project, one transcript and a history entry. */
function makeHome(): { home: string; cwd: string; dir: string; sessionId: string } {
  const root = mkdtempSync(join(tmpdir(), "cp-store-"));
  const home = join(root, ".claude");
  const cwd = join(root, "Work", "Demo");
  const sessionId = "11111111-2222-3333-4444-555555555555";
  const dir = encodeProjectPath(cwd);
  mkdirSync(join(home, "projects", dir), { recursive: true });
  mkdirSync(join(home, "projects", dir, "memory"));
  mkdirSync(join(home, "sessions"), { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(
    join(home, "projects", dir, `${sessionId}.jsonl`),
    `${JSON.stringify({ type: "user", cwd, sessionId })}\n`,
  );
  writeFileSync(
    join(home, "history.jsonl"),
    `${JSON.stringify({ display: "첫 프롬프트\n둘째 줄", sessionId })}\n`,
  );
  writeFileSync(join(root, ".claude.json"), JSON.stringify({ projects: { [cwd]: {} } }));
  return { home, cwd, dir, sessionId };
}

describe("path encoding", () => {
  it("matches Claude Code's own scheme", () => {
    expect(encodeProjectPath("C:\\Users\\Terry")).toBe("C--Users-Terry");
    expect(encodeProjectPath("C:/Local/OneDrive - Contoso/문서/99. Archive"))
      .toBe("C--Local-OneDrive---Contoso----99--Archive");
  });
});

describe("Store.scan", () => {
  let fixture: ReturnType<typeof makeHome>;
  let store: Store;

  beforeEach(() => {
    fixture = makeHome();
    store = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
  });

  it("reads the project, its folder and its session", () => {
    const [project] = store.scan();
    expect(project?.dir).toBe(fixture.dir);
    expect(project?.cwd).toBe(fixture.cwd);
    expect(project?.hasMemory).toBe(true);
    expect(project?.sessions).toHaveLength(1);
    expect(project?.sessions[0]?.title).toBe("첫 프롬프트");   // first line of the first prompt
    expect(project?.sessions[0]?.named).toBe(false);
    expect(project?.sessions[0]?.live).toBe(false);
  });

  it("marks a session live only while its pid exists", () => {
    writeFileSync(
      join(fixture.home, "sessions", "4242.json"),
      JSON.stringify({ pid: 4242, sessionId: fixture.sessionId }),
    );
    const dead = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
    expect(dead.scan()[0]?.sessions[0]?.live).toBe(false);
    const alive = new Store(fixture.home, { isAlive: (pid) => pid === 4242, folderExists: () => true });
    expect(alive.scan()[0]?.sessions[0]).toMatchObject({ live: true, pid: 4242 });
  });

  it("counts the shells and monitors a running session left going, and none for one that is not running", () => {
    const transcript = join(fixture.home, "projects", fixture.dir, `${fixture.sessionId}.jsonl`);
    const later = new Date(Date.now() + 60_000).toISOString();
    appendFileSync(transcript, [
      { type: "user", timestamp: later, toolUseResult: { backgroundTaskId: "s1" } },
      { type: "user", timestamp: later, toolUseResult: { taskId: "m1", timeoutMs: 3_600_000 } },
      { type: "user", timestamp: later, toolUseResult: { backgroundTaskId: "s2" } },
      { type: "user", message: { content: "<task-notification>\n<task-id>s2</task-id>\n<status>completed</status>\n</task-notification>" } },
    ].map((entry) => `${JSON.stringify(entry)}\n`).join(""));
    writeFileSync(join(fixture.home, "sessions", "4242.json"),
      JSON.stringify({ pid: 4242, sessionId: fixture.sessionId, status: "idle", startedAt: Date.now() }));
    expect(store.scan()[0]?.sessions[0]?.background).toBeNull();
    const alive = new Store(fixture.home, { isAlive: (pid) => pid === 4242, folderExists: () => true });
    expect(alive.scan()[0]?.sessions[0]?.background).toEqual({ shells: 1, monitors: 1 });
  });

  it("recovers the folder from .claude.json once the transcripts are gone", () => {
    const [project] = store.scan();
    store.deleteSession(project!.sessions[0]!);
    const after = store.scan()[0];
    expect(after?.sessions).toHaveLength(0);
    expect(after?.cwd).toBe(fixture.cwd);
  });

  it("renames a session the way /rename does, so /resume shows it too", () => {
    const session = store.scan()[0]!.sessions[0]!;
    store.renameSession(session, "새 제목");
    const sidecar = join(fixture.home, "projects", fixture.dir, fixture.sessionId, "custom-title.json");
    expect(JSON.parse(readFileSync(sidecar, "utf8")).customTitle).toBe("새 제목");
    const lines = readFileSync(session.file, "utf8").trim().split("\n");
    expect(JSON.parse(lines[lines.length - 1] as string)).toEqual({
      type: "custom-title", customTitle: "새 제목", sessionId: fixture.sessionId,
    });
    const renamed = store.scan()[0]!.sessions[0]!;
    expect(renamed.title).toBe("새 제목");
    expect(renamed.named).toBe(true);
    expect(renamed.prompt).toBe("첫 프롬프트");            // the original prompt is still known
  });

  it("aliases a project and clears the alias again", () => {
    const project = store.scan()[0]!;
    store.renameProject(project, "데모");
    expect(store.scan()[0]?.name).toBe("데모");
    store.renameProject(store.scan()[0]!, "");
    expect(store.scan()[0]?.name).toBe("Demo");
  });

  it("deletes a project with everything under it", () => {
    store.deleteProject(store.scan()[0]!);
    expect(store.scan()).toHaveLength(0);
    expect(existsSync(join(fixture.home, "projects", fixture.dir))).toBe(false);
  });

  it("re-reads history.jsonl only when it changed", () => {
    const first = store.historyTitles();
    expect(store.historyTitles()).toBe(first);                       // cache hit: same object
    writeFileSync(
      join(fixture.home, "history.jsonl"),
      `${JSON.stringify({ display: "다른 프롬프트", sessionId: fixture.sessionId })}\n`,
    );
    expect(store.historyTitles()).not.toBe(first);
    expect(store.historyTitles().get(fixture.sessionId)).toBe("다른 프롬프트");
  });

  it("reports a project whose folder is gone", () => {
    const missing = new Store(fixture.home, { isAlive: () => false, folderExists: () => false });
    expect(missing.scan()[0]?.exists).toBe(false);
  });
});

describe("Claude Code's state file", () => {
  it("still names a folder when .claude.json was saved with a BOM", () => {
    // Windows tools write one by default, and JSON.parse throws on it: the store read the throw as
    // "no projects known", so a project only .claude.json names silently lost its folder.
    const { home, cwd, dir } = makeHome();
    const file = join(home, "..", ".claude.json");
    writeFileSync(file, String.fromCharCode(0xfeff) + readFileSync(file, "utf8"), "utf8");
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });
    expect(store.knownPaths().get(dir)).toBe(cwd);
  });
});

describe("reading transcripts", () => {
  it("finds the cwd without reading the whole file", () => {
    const { home } = makeHome();
    const dir = join(home, "projects", "C--big");
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "11111111-2222-3333-4444-555555555555.jsonl");
    // A first line with the cwd, then far more than any head-read would cover.
    const filler = `${JSON.stringify({ type: "assistant", text: "x".repeat(2000) })}
`;
    writeFileSync(file, `${JSON.stringify({ type: "user", cwd: "C:\big" })}
${filler.repeat(4000)}`);

    const store = new Store(home, { isAlive: () => false, folderExists: () => true });
    const started = Date.now();
    expect(store.transcriptCwd(file)).toBe("C:\big");
    // Generous, but a full read of an 8 MB file cannot make it: this is about the shape, not speed.
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("paths that do not answer", () => {
  it("does not wait for an unreachable network share", () => {
    const home = makeHome().home;
    // A host that cannot exist: on Windows this is an SMB lookup that blocks for about ten seconds
    // per call, which is what used to freeze the window on every scan.
    const cwd = "\\hangar-no-such-host-9f3a\share\project";
    const dir = join(home, "projects", cwd.replace(/[^A-Za-z0-9]/g, "-"));
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "22222222-3333-4444-5555-666666666666.jsonl"),
      `${JSON.stringify({ type: "user", cwd })}
`,
    );

    const store = new Store(home, { isAlive: () => false });   // the real folderExists on purpose
    const started = Date.now();
    const projects = store.scan();
    const elapsed = Date.now() - started;

    expect(projects.length).toBeGreaterThan(0);
    // The probe runs in the background; the scan itself may not wait for it.
    expect(elapsed, `scan took ${elapsed} ms`).toBeLessThan(2000);
  });
});

describe("Store.addProject", () => {
  it("lists a folder that has never had a session, under its real path", () => {
    const fixture = makeHome();
    const store = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
    const cwd = join(fixture.home, "..", "Work", "Fresh");
    mkdirSync(cwd, { recursive: true });

    const dir = store.addProject(cwd);

    expect(dir).toBe(encodeProjectPath(cwd));
    expect(existsSync(join(fixture.home, "projects", dir))).toBe(true);
    // No transcript and no .claude.json entry name this folder — the app's own note has to.
    const added = store.scan().find((p) => p.dir === dir);
    expect(added?.cwd).toBe(cwd);
    expect(added?.name).toBe("Fresh");
    expect(added?.sessions).toHaveLength(0);
  });

  it.runIf(process.platform === "win32")("notes a folder that differs only in letter case under its name on disk", () => {
    const { home, cwd, dir } = makeHome();
    const config = new ConfigStore(home);
    const store = new Store(home, { isAlive: () => false, folderExists: () => true, config });

    const added = store.addProject(cwd.replace(/Demo$/, "demo"));

    expect(added).toBe(dir);
    // A key spelled the other way names no folder in the listing and would never be cleaned up.
    expect(Object.keys(config.addedProjects())).toEqual([dir]);
  });
});

describe("titles come from the transcript, not the history file", () => {
  it("shows the title Claude Code generated, in preference to the raw first prompt", () => {
    const fixture = makeHome();
    const transcript = join(fixture.home, "projects", fixture.dir, `${fixture.sessionId}.jsonl`);
    appendFileSync(
      transcript,
      `${JSON.stringify({ type: "ai-title", aiTitle: "다듬어진 제목", sessionId: fixture.sessionId })}\n`,
    );
    const store = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
    const session = store.scan()[0]?.sessions[0];
    expect(session?.title).toBe("다듬어진 제목");
    expect(session?.prompt).toBe("첫 프롬프트");     // the question itself is still known
    expect(session?.named).toBe(false);             // and it is not treated as a name the user chose
  });

  it("still lets a name the user chose win over it", () => {
    const fixture = makeHome();
    appendFileSync(
      join(fixture.home, "projects", fixture.dir, `${fixture.sessionId}.jsonl`),
      `${JSON.stringify({ type: "ai-title", aiTitle: "다듬어진 제목" })}\n`,
    );
    const store = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
    store.renameSession(store.scan()[0]!.sessions[0]!, "내가 붙인 이름");
    expect(store.scan()[0]?.sessions[0]?.title).toBe("내가 붙인 이름");

    // An empty name takes it off again — the only way back for a session whose generated title an
    // earlier version of this app overwrote by passing --name.
    store.renameSession(store.scan()[0]!.sessions[0]!, "");
    const back = store.scan()[0]?.sessions[0];
    expect(back?.title).toBe("다듬어진 제목");
    expect(back?.named).toBe(false);
  });

  it("leaves out a title-only file, which has no conversation to open", () => {
    const fixture = makeHome();
    const stub = "88888888-2222-3333-4444-555555555555";
    writeFileSync(
      join(fixture.home, "projects", fixture.dir, `${stub}.jsonl`),
      `${JSON.stringify({ type: "ai-title", aiTitle: "어딘가 다른 파일에 있는 대화" })}\n`
      + `${JSON.stringify({ type: "agent-name", agentName: "어딘가 다른 파일에 있는 대화" })}\n`,
    );
    const store = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
    const sessions = store.scan()[0]?.sessions ?? [];
    expect(sessions.map((s) => s.id)).toEqual([fixture.sessionId]);
  });
});

describe("pins", () => {
  it("puts a pinned project and a pinned session first, and takes the pin off again", () => {
    const fixture = makeHome();
    const store = new Store(fixture.home, { isAlive: () => false, folderExists: () => true });
    // BOTH sides are stamped, not just the newer one: the fixture's file is written when the test
    // runs, which is after this module was loaded, so a constant captured at load time is older
    // than it and the "newer" project would sort second.
    utimesSync(join(fixture.home, "projects", fixture.dir, `${fixture.sessionId}.jsonl`), HOUR_AGO, HOUR_AGO);
    // A second project, used more recently than the fixture's, and a second, newer session in it.
    const other = join(fixture.home, "..", "Work", "Other");
    const otherDir = store.addProject(other);
    const newer = "99999999-2222-3333-4444-555555555555";
    const newest = join(fixture.home, "projects", otherDir, `${newer}.jsonl`);
    writeFileSync(newest, `${JSON.stringify({ type: "user", cwd: other, sessionId: newer })}\n`);
    // Stamped rather than left to the clock: two files written inside the same millisecond leave
    // "newest first" to chance, which under a full run is a coin toss.
    utimesSync(newest, MINUTE_AGO, NOW);
    expect(store.scan()[0]?.dir).toBe(otherDir);                 // newest use first, as before

    const config = new ConfigStore(fixture.home);
    expect(config.togglePin("projects", fixture.dir)).toBe(true);
    const [first] = store.scan();
    expect(first?.dir).toBe(fixture.dir);
    expect(first?.pinned).toBe(true);

    expect(config.togglePin("projects", fixture.dir)).toBe(false);
    expect(store.scan()[0]?.dir).toBe(otherDir);

    // Sessions pin the same way, inside their project.
    const older = fixture.sessionId;
    const second = join(fixture.home, "projects", fixture.dir, `${newer}.jsonl`);
    writeFileSync(second, `${JSON.stringify({ type: "user", cwd: fixture.cwd, sessionId: newer })}\n`);
    utimesSync(second, MINUTE_AGO, NOW);
    utimesSync(join(fixture.home, "projects", fixture.dir, `${older}.jsonl`), MINUTE_AGO, HOUR_AGO);
    expect(store.scan().find((p) => p.dir === fixture.dir)?.sessions[0]?.id).toBe(newer);
    config.togglePin("sessions", older);
    const sessions = store.scan().find((p) => p.dir === fixture.dir)?.sessions ?? [];
    expect(sessions[0]?.id).toBe(older);
    expect(sessions[0]?.pinned).toBe(true);
    expect(sessions[1]?.pinned).toBe(false);
  });
});

describe("sessionStatus", () => {
  it("reports what the registry says about a running session, and nothing for an unknown pid", () => {
    const { home, sessionId } = makeHome();
    writeFileSync(join(home, "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId, status: "busy" }));
    const store = new Store(home, { isAlive: () => true });
    expect(store.sessionStatus(4242)).toBe("busy");
    expect(store.sessionStatus(1)).toBeNull();
  });
});

const LINE = String.fromCharCode(10);

describe("a clear that happened while the app was closed", () => {
  it("is still one row: the transcript names the session it carried on from", () => {
    const { home, cwd, dir } = makeHome();
    const project = join(home, "projects", dir);
    const older = "12341234-1111-2222-3333-444444444444";
    const newer = "56785678-1111-2222-3333-444444444444";
    writeFileSync(join(project, `${older}.jsonl`), [
      JSON.stringify({ type: "user", cwd, sessionId: older, message: { content: "어제 하던 일" }, origin: { kind: "human" } }),
      JSON.stringify({ type: "assistant", message: { content: "…" } }),
    ].join(LINE) + LINE);
    writeFileSync(join(project, `${newer}.jsonl`), [
      JSON.stringify({ type: "user", cwd, sessionId: newer, message: { content: "<command-name>/clear</command-name>" } }),
      // What Claude Code re-emits into the new transcript: the context attachments of the old one.
      JSON.stringify({ type: "attachment", sessionId: newer, session_id: older, attachment: { type: "file" } }),
      JSON.stringify({ type: "assistant", message: { content: "…" } }),
    ].join(LINE) + LINE);
    // No cache/hangar-chains.json at all: nothing watched this happen.
    const sessions = new Store(home, { isAlive: () => false }).scan().find((p) => p.dir === dir)?.sessions ?? [];
    expect(sessions.map((s) => s.id)).not.toContain(older);
    expect(sessions.find((s) => s.id === newer)?.continues).toBe(1);
  });
});

describe("a clear the app watched happen", () => {
  it("is one row even though the old transcript stopped hours earlier", () => {
    const { home, cwd, dir } = makeHome();
    const project = join(home, "projects", dir);
    const older = "cccccccc-1111-2222-3333-444444444444";
    const newer = "dddddddd-1111-2222-3333-444444444444";
    for (const [id, text] of [[older, "어제 하던 일"], [newer, "오늘 할 일"]] as const) {
      writeFileSync(join(project, `${id}.jsonl`), [
        JSON.stringify({ type: "user", cwd, sessionId: id, message: { content: text }, origin: { kind: "human" } }),
        JSON.stringify({ type: "assistant", message: { content: "…" } }),
      ].join(LINE) + LINE);
    }
    const day = 24 * 3600_000;
    utimesSync(join(project, `${older}.jsonl`), new Date(Date.now() - day), new Date(Date.now() - day));
    mkdirSync(join(home, "cache"), { recursive: true });
    writeFileSync(join(home, "cache", "hangar-chains.json"), JSON.stringify({ chains: [{ from: older, to: newer }] }));

    const sessions = new Store(home, { isAlive: () => false }).scan().find((p) => p.dir === dir)?.sessions ?? [];
    expect(sessions.map((s) => s.id)).not.toContain(older);
    expect(sessions.find((s) => s.id === newer)?.continues).toBe(1);
  });
});

describe("deleting a cleared conversation", () => {
  it("takes the transcripts folded under it, so nothing reappears as its own row", () => {
    const { home, cwd, dir } = makeHome();
    const project = join(home, "projects", dir);
    const older = "ffffffff-1111-2222-3333-444444444444";
    const newer = "99999999-1111-2222-3333-444444444444";
    for (const [id, text] of [[older, "어제"], [newer, "오늘"]] as const) {
      writeFileSync(join(project, `${id}.jsonl`), [
        JSON.stringify({ type: "user", cwd, sessionId: id, message: { content: text }, origin: { kind: "human" } }),
        JSON.stringify({ type: "assistant", message: { content: "…" } }),
      ].join(LINE) + LINE);
      mkdirSync(join(project, id), { recursive: true });
      writeFileSync(join(project, id, "custom-title.json"), JSON.stringify({ customTitle: text }));
    }
    mkdirSync(join(home, "cache"), { recursive: true });
    writeFileSync(join(home, "cache", "hangar-chains.json"), JSON.stringify({ chains: [{ from: older, to: newer }] }));

    const store = new Store(home, { isAlive: () => false });
    const row = store.scan().find((p) => p.dir === dir)?.sessions.find((s) => s.id === newer);
    expect(row?.folded).toEqual([older]);
    store.deleteSession(row!);
    expect(existsSync(join(project, `${older}.jsonl`))).toBe(false);
    expect(existsSync(join(project, older))).toBe(false);
    expect(existsSync(join(project, `${newer}.jsonl`))).toBe(false);
  });
});

describe("a session with nothing in it yet", () => {
  it("is called what Claude Code calls it, not \"(no prompt)\"", () => {
    const { home, cwd, dir } = makeHome();
    const id = "eeeeeeee-1111-2222-3333-444444444444";
    // What /clear leaves behind for a moment: the echo of the command and nothing else.
    writeFileSync(join(home, "projects", dir, `${id}.jsonl`), JSON.stringify({
      type: "user", cwd, sessionId: id, message: { content: "<command-name>/clear</command-name>" },
    }) + LINE);
    const sessions = new Store(home, { isAlive: () => false }).scan().find((p) => p.dir === dir)?.sessions ?? [];
    expect(sessions.find((s) => s.id === id)?.title).toBe(NO_NAME_YET);
  });
});

describe("watching the live registry", () => {
  it("notices a session changing hands without anyone asking for the list", () => {
    const { home } = makeHome();
    const file = join(home, "sessions", "4242.json");
    const entry = (id: string) => JSON.stringify({ pid: 4242, sessionId: id, procStart: "13434117720165242" });
    const store = new Store(home, { isAlive: () => false });

    writeFileSync(file, entry("first"));
    store.watchRegistry();                       // no scan(): the page may be throttled or closed
    writeFileSync(file, entry("second"));
    store.watchRegistry();

    const chains = JSON.parse(readFileSync(join(home, "cache", "hangar-chains.json"), "utf8"));
    expect(chains).toEqual({ chains: [{ from: "first", to: "second" }] });
  });
});

describe("a conversation split by /clear", () => {
  it("is one row: the new transcript, counting the finished one folded under it", async () => {
    const { home, cwd, dir } = makeHome();
    const project = join(home, "projects", dir);
    const older = "aaaaaaaa-1111-2222-3333-444444444444";
    const newer = "bbbbbbbb-1111-2222-3333-444444444444";
    const name = (id: string) => {
      mkdirSync(join(project, id), { recursive: true });
      writeFileSync(join(project, id, "custom-title.json"), JSON.stringify({ customTitle: "번역기" }));
    };
    writeFileSync(join(project, `${older}.jsonl`), [
      JSON.stringify({ type: "user", cwd, sessionId: older, message: { content: "아래 내용을 영어로" }, origin: { kind: "human" } }),
      JSON.stringify({ type: "assistant", message: { content: "…" } }),
    ].join("\n") + "\n");
    name(older);
    await new Promise((resolve) => setTimeout(resolve, 30));    // born later, measurably
    writeFileSync(join(project, `${newer}.jsonl`), [
      JSON.stringify({ type: "custom-title", customTitle: "번역기", sessionId: newer }),
      JSON.stringify({ type: "user", cwd, sessionId: newer, message: { content: "<command-name>/clear</command-name>" } }),
    ].join("\n") + "\n");
    name(newer);
    const store = new Store(home, { isAlive: () => false });
    const sessions = store.scan().find((p) => p.dir === dir)?.sessions ?? [];
    const row = sessions.find((s) => s.id === newer);
    expect(sessions.map((s) => s.id)).not.toContain(older);
    expect(row?.continues).toBe(1);
    expect(row?.prompt).toBe("아래 내용을 영어로");                  // borrowed until something is typed
    expect(row?.title).toBe("번역기");
  });
});

/** A second project beside a fixture's, with one session of its own. */
function secondProject(home: string): { cwd: string; dir: string; id: string } {
  const cwd = join(home, "..", "Work", "Other");
  const dir = encodeProjectPath(cwd);
  const id = "22222222-3333-4444-5555-666666666666";
  mkdirSync(join(home, "projects", dir), { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(home, "projects", dir, `${id}.jsonl`), [
    JSON.stringify({ type: "user", cwd, sessionId: id, message: { content: "다른 일" }, origin: { kind: "human" } }),
    JSON.stringify({ type: "assistant", message: { content: "…" } }),
  ].join(LINE) + LINE);
  return { cwd, dir, id };
}

describe("Store.moveSession", () => {
  it("takes the folded transcripts and the custom title along; the target keeps its own path", async () => {
    const { home, cwd, dir } = makeHome();
    const project = join(home, "projects", dir);
    const older = "a1a1a1a1-1111-2222-3333-444444444444";
    const newer = "b2b2b2b2-1111-2222-3333-444444444444";
    for (const [id, text] of [[older, "어제"], [newer, "오늘"]] as const) {
      writeFileSync(join(project, `${id}.jsonl`), [
        JSON.stringify({ type: "user", cwd, sessionId: id, message: { content: text }, origin: { kind: "human" } }),
        JSON.stringify({ type: "assistant", message: { content: "…" } }),
      ].join(LINE) + LINE);
    }
    mkdirSync(join(project, newer));
    writeFileSync(join(project, newer, "custom-title.json"), JSON.stringify({ customTitle: "옮길 세션" }));
    mkdirSync(join(home, "cache"), { recursive: true });
    writeFileSync(join(home, "cache", "hangar-chains.json"), JSON.stringify({ chains: [{ from: older, to: newer }] }));
    const target = secondProject(home);
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });
    const row = store.scan().find((p) => p.dir === dir)!.sessions.find((s) => s.id === newer)!;
    expect(row.folded).toEqual([older]);

    const outcome = await store.moveSession(row, target.dir, target.cwd);

    expect(outcome.leftovers).toEqual([]);
    const after = store.scan();
    const moved = after.find((p) => p.dir === target.dir)!;
    expect(moved.cwd).toBe(target.cwd);
    expect(moved.sessions.find((s) => s.id === newer)).toMatchObject({ title: "옮길 세션", continues: 1 });
    expect(readFileSync(join(home, "projects", target.dir, `${older}.jsonl`), "utf8")).toContain(JSON.stringify(target.cwd));
    expect(after.find((p) => p.dir === dir)!.sessions.map((s) => s.id)).not.toContain(newer);
    expect(existsSync(join(project, `${older}.jsonl`))).toBe(false);
    expect(existsSync(join(project, "memory"))).toBe(true);           // memory is the project's, it stays
  });

  it("refuses a session that started running since the last scan", async () => {
    const { home, dir, sessionId } = makeHome();
    const target = secondProject(home);
    const store = new Store(home, { isAlive: (pid) => pid === 4242, folderExists: () => true });
    const row = store.scan().find((p) => p.dir === dir)!.sessions[0]!;
    writeFileSync(join(home, "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId }));

    await expect(store.moveSession(row, target.dir, target.cwd)).rejects.toThrow(/running/);
    expect(existsSync(join(home, "projects", dir, `${sessionId}.jsonl`))).toBe(true);
  });
});

describe("Store.relocateProject", () => {
  it("moves every transcript and the memory to the new folder, with its name and pin", async () => {
    const { home, dir, sessionId } = makeHome();
    writeFileSync(join(home, "projects", dir, "memory", "MEMORY.md"), "- 기억");
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });
    store.renameProject(store.scan()[0]!, "데모");
    new ConfigStore(home).togglePin("projects", dir);
    const newCwd = join(home, "..", "Work", "Moved");

    const outcome = await store.relocateProject(store.scan()[0]!, newCwd);

    expect(outcome.leftovers).toEqual([]);
    const newDir = encodeProjectPath(newCwd);
    expect(existsSync(join(home, "projects", dir))).toBe(false);
    const [project] = store.scan();
    expect(project).toMatchObject({ dir: newDir, cwd: newCwd, name: "데모", pinned: true, hasMemory: true });
    expect(project!.sessions.map((s) => s.id)).toEqual([sessionId]);
    expect(readFileSync(join(home, "projects", newDir, "memory", "MEMORY.md"), "utf8")).toBe("- 기억");
  });

  it("merges into a project already there, keeping its memory file and the old one beside it", async () => {
    const { home, dir, sessionId } = makeHome();
    writeFileSync(join(home, "projects", dir, "memory", "MEMORY.md"), "old");
    const target = secondProject(home);
    mkdirSync(join(home, "projects", target.dir, "memory"));
    writeFileSync(join(home, "projects", target.dir, "memory", "MEMORY.md"), "theirs");
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });

    await store.relocateProject(store.scan().find((p) => p.dir === dir)!, target.cwd);

    const merged = store.scan();
    expect(merged.map((p) => p.dir)).toEqual([target.dir]);
    expect(merged[0]!.sessions.map((s) => s.id).sort()).toEqual([sessionId, target.id].sort());
    const memory = join(home, "projects", target.dir, "memory");
    expect(readFileSync(join(memory, "MEMORY.md"), "utf8")).toBe("theirs");
    expect(readFileSync(join(memory, `MEMORY.from-${dir}.md`), "utf8")).toBe("old");
  });

  it("refuses when a transcript on disk, newer than the last scan, belongs to a running session", async () => {
    const { home, cwd, dir } = makeHome();
    const store = new Store(home, { isAlive: (pid) => pid === 4242, folderExists: () => true });
    const project = store.scan()[0]!;
    const late = "c3c3c3c3-1111-2222-3333-444444444444";
    writeFileSync(join(home, "projects", dir, `${late}.jsonl`), `${JSON.stringify({ type: "user", cwd, sessionId: late })}\n`);
    writeFileSync(join(home, "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: late }));

    await expect(store.relocateProject(project, join(home, "..", "Work", "Moved"))).rejects.toThrow(/running/);
    expect(existsSync(join(home, "projects", dir, `${late}.jsonl`))).toBe(true);
  });

  // NTFS: `-Demo` and `-demo` are one folder. Merging it into itself and then removing "the old
  // folder" deleted the project, memory included.
  it.runIf(process.platform === "win32")("rewrites in place when the new path differs only in letter case", async () => {
    const { home, cwd, dir, sessionId } = makeHome();
    writeFileSync(join(home, "projects", dir, "memory", "MEMORY.md"), "precious");
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });
    const newCwd = cwd.replace(/Demo$/, "demo");

    await store.relocateProject(store.scan()[0]!, newCwd);

    expect(readdirSync(join(home, "projects", dir, "memory"))).toEqual(["MEMORY.md"]);
    expect(readFileSync(join(home, "projects", dir, "memory", "MEMORY.md"), "utf8")).toBe("precious");
    const [project] = store.scan();
    expect(project).toMatchObject({ dir, cwd: newCwd });
    expect(project!.sessions.map((s) => s.id)).toEqual([sessionId]);
  });

  it.runIf(process.platform === "win32")("keeps a project with no sessions when the new path differs only in letter case", async () => {
    const { home, cwd, dir, sessionId } = makeHome();
    rmSync(join(home, "projects", dir, `${sessionId}.jsonl`));
    writeFileSync(join(home, "projects", dir, "memory", "MEMORY.md"), "precious");
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });

    await store.relocateProject(store.scan()[0]!, cwd.replace(/Demo$/, "demo"));

    expect(readFileSync(join(home, "projects", dir, "memory", "MEMORY.md"), "utf8")).toBe("precious");
  });
});

describe("deleting a project but keeping its memory", () => {
  it("leaves a row with no sessions, its path and its memory", () => {
    const { home, cwd, dir } = makeHome();
    // Nothing else names the folder: the row must be kept by the app's own note.
    writeFileSync(join(home, "..", ".claude.json"), JSON.stringify({ projects: {} }));
    const store = new Store(home, { isAlive: () => false, folderExists: () => true });

    store.deleteProject(store.scan()[0]!, { keepMemory: true });

    const [project] = store.scan();
    expect(project).toMatchObject({ dir, cwd, hasMemory: true });
    expect(project!.sessions).toHaveLength(0);
    expect(existsSync(join(home, "projects", dir, "memory"))).toBe(true);
  });
});
