/**
 * End-to-end: a session says what it is doing, before its name.
 *
 * Claude Code writes that into its registry entry — "busy" while answering, "waiting" while asking
 * the person something, "idle" once the turn is theirs (all three measured in `sessions/<pid>.json`).
 * The row draws a ringed dot for the first, a question mark for the second and a tick for the third,
 * so a glance across the list says which session is asking and which has finished. The Running tab
 * gathers every live session in one list, the one asking first.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, expect, test } from "@playwright/test";

import { mainWindow } from "./appWindow.js";

const WORKING = "aaaaaaaa-1111-2222-3333-444444444444";
const ASKING = "bbbbbbbb-1111-2222-3333-444444444444";
const DONE = "cccccccc-1111-2222-3333-444444444444";
const FINISHED = "dddddddd-1111-2222-3333-444444444444";
const BACKGROUND = "ffffffff-1111-2222-3333-444444444444";

/**
 * A home whose registry says one session is busy, one is waiting and one is idle.
 *
 * The pids are this test's own process, because the app asks the operating system whether a pid is
 * alive and a made-up number is not.
 */
function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "hangar-status-"));
  const home = join(root, ".claude");
  const workspace = join(root, "workspace");
  const dir = workspace.replace(/[^A-Za-z0-9]/g, "-");
  mkdirSync(join(home, "projects", dir), { recursive: true });
  mkdirSync(join(home, "sessions"), { recursive: true });
  mkdirSync(workspace, { recursive: true });

  const named: [string, string][] = [[WORKING, "답변 중"], [ASKING, "확인 요청"], [DONE, "끝난 대화"], [FINISHED, "닫힌 대화"], [BACKGROUND, "셸 기다림"]];
  for (const [id, title] of named) {
    writeFileSync(join(home, "projects", dir, `${id}.jsonl`), [
      JSON.stringify({ type: "user", cwd: workspace, sessionId: id, message: { content: title }, origin: { kind: "human" } }),
      JSON.stringify({ type: "assistant", message: { content: "…" } }),
    ].join("\n") + "\n");
  }
  // Finished its turn with two shells and a monitor still running: Claude Code's "2 shells, 1 monitor".
  const now = new Date().toISOString();
  writeFileSync(join(home, "projects", dir, `${BACKGROUND}.jsonl`), [
    { type: "user", timestamp: now, toolUseResult: { backgroundTaskId: "s1" } },
    { type: "user", timestamp: now, toolUseResult: { backgroundTaskId: "s2" } },
    { type: "user", timestamp: now, toolUseResult: { taskId: "m1", timeoutMs: 3_600_000 } },
  ].map((entry) => JSON.stringify(entry)).join("\n") + "\n", { flag: "a" });
  const states: [string, string, number][] = [[WORKING, "busy", 1], [ASKING, "waiting", 2], [DONE, "idle", 3], [BACKGROUND, "idle", 4]];
  for (const [id, status, n] of states) {
    writeFileSync(join(home, "sessions", `${process.pid}${n}.json`), JSON.stringify({
      pid: process.pid, sessionId: id, status, cwd: workspace, procStart: `13434000000000000${n}`, startedAt: Date.now() - 60_000,
    }));
  }
  // A second project with nothing running in it: the one whose mark must stay quiet.
  const quiet = join(root, "quiet");
  const quietDir = quiet.replace(/[^A-Za-z0-9]/g, "-");
  mkdirSync(join(home, "projects", quietDir), { recursive: true });
  mkdirSync(quiet, { recursive: true });
  const old = "eeeeeeee-1111-2222-3333-444444444444";
  writeFileSync(join(home, "projects", quietDir, `${old}.jsonl`), [
    JSON.stringify({ type: "user", cwd: quiet, sessionId: old, message: { content: "조용한 프로젝트" }, origin: { kind: "human" } }),
    JSON.stringify({ type: "assistant", message: { content: "…" } }),
  ].join(String.fromCharCode(10)) + String.fromCharCode(10));
  writeFileSync(join(root, ".claude.json"), JSON.stringify({ projects: { [workspace]: {}, [quiet]: {} } }));
  return home;
}

async function launch(home: string) {
  const app = await electron.launch({
    args: [".", "--lang=en-US"],
    cwd: process.cwd(),
    env: { ...process.env, CLAUDE_HOME: home },
  });
  const page = await mainWindow(app);
  await page.waitForLoadState("domcontentloaded");
  await page.locator(".row").first().waitFor({ state: "visible", timeout: 30_000 });
  return { app, page };
}

test("a busy session shows a ringed dot, one asking a question mark, a finished one a tick, a closed one neither", async () => {
  const home = fixture();
  const { app, page } = await launch(home);

  try {
    // Two projects now, and the list orders them by last use: pick the busy one by name.
    await page.locator(".row").filter({ hasText: "workspace" }).first().dblclick();
    await expect(page.getByText("답변 중").first()).toBeVisible();

    const markOf = async (title: string): Promise<string> => {
      const row = page.locator(".row").filter({ hasText: title }).first();
      const bell = row.locator("span[title]").filter({ has: page.locator("svg") });
      if (await bell.count()) return String(await bell.first().getAttribute("title"));
      return String(await row.locator("span[title]").first().getAttribute("title"));
    };

    // One word, in the language the window is in — this run is English (--lang=en-US).
    expect(await markOf("답변 중"), "the busy session").toBe("busy");
    expect(await markOf("확인 요청"), "the session asking something").toBe("waiting");
    expect(await markOf("끝난 대화"), "the session that finished").toBe("idle");
    // Asking and finished are two different marks, not one bell for both.
    const glyph = async (title: string): Promise<string> =>
      String(await page.locator(".row").filter({ hasText: title }).first().locator("svg").first().getAttribute("data-mark"));
    expect(await glyph("확인 요청")).toBe("asking");
    expect(await glyph("끝난 대화")).toBe("done");
    // Finished, but with work it started still running: not done, and it says what it waits on.
    expect(await glyph("셸 기다림")).toBe("background");
    expect(await markOf("셸 기다림")).toBe("background work: shells 2 · monitors 1");
    expect(await markOf("닫힌 대화"), "the session that is not running").toBe("closed");
    // Busy is a ring that stays put: a pulse animated for as long as the session worked and kept the
    // compositor drawing at the display's rate the whole time.
    const busyDot = page.locator(".row").filter({ hasText: "답변 중" }).first().locator("span[title]").first();
    expect(await busyDot.evaluate((el) => el.getAnimations().length), "the busy mark does not animate").toBe(0);
    expect(await busyDot.evaluate((el) => getComputedStyle(el).outlineStyle), "the busy mark has its ring").not.toBe("none");
    // The project rows speak the same four words: the busiest thing happening inside each.
    await page.keyboard.press("Escape");
    const busyProject = page.locator(".row").filter({ hasText: "workspace" }).first();
    await expect(busyProject.locator("span[title]").first()).toHaveAttribute("title", "busy");
    expect(await busyProject.locator("span[title]").first().getAttribute("class")).not.toContain("bg-ink-500");
    expect(await busyProject.locator("span[title]").first().evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(await busyProject.locator("span[title]").first().evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");

    const quietProject = page.locator(".row").filter({ hasText: "quiet" }).first();
    await expect(quietProject.locator("span[title]").first()).toHaveAttribute("title", "closed");
    expect(await quietProject.locator("span[title]").first().getAttribute("class"), "nothing runs there: the dot stays quiet")
      .toContain("bg-ink-500");
  } finally {
    await app.close();
    rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("the Running tab gathers the live sessions, the one asking first, and counts the questions on the tab", async () => {
  const home = fixture();
  const { app, page } = await launch(home);
  try {
    const tab = page.getByTestId("pane-tab-live");
    await expect(page.getByTestId("pane-badge-live"), "one session is asking, seen from any tab").toHaveText("1");
    await tab.click();
    const rows = page.getByTestId("live-row");
    await expect(rows).toHaveCount(4);
    const texts = await rows.allInnerTexts();
    expect(texts[0], "asking first").toContain("확인 요청");
    expect(texts[1], "then finished").toContain("끝난 대화");
    expect(texts[2], "then waiting on its background work").toContain("셸 기다림");
    expect(texts[2], "saying what it waits on").toContain("shells 2 · monitors 1");
    expect(texts[3], "then answering").toContain("답변 중");
    expect(texts.join(" "), "a closed session is not running").not.toContain("닫힌 대화");
    expect(texts[0], "with the project it belongs to").toContain("workspace");
  } finally {
    await app.close();
    rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
});
