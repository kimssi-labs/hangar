/**
 * What a session row shows about itself before its name.
 *
 * Claude Code writes what each running session is doing into its registry entry: `busy` while it is
 * answering, `waiting` while it is asking the person something, `idle` once it has finished and the
 * turn is theirs. Measured on this machine, all three appear in `sessions/<pid>.json`.
 *
 * Three marks, one per thing the person does about it: wait while it works, answer while it asks,
 * read what it finished. Asking and finished used to share one bell, and with several sessions
 * running nobody could tell a question from a finished answer (reported). A state the registry may
 * learn later reads as finished: the turn is the person's. A session that is not running has no mark
 * — it is a transcript, not a conversation waiting for anyone.
 *
 * A fourth: finished its turn, but with shells or monitors it started still running
 * (core/backgroundTasks.ts). It is not done; it wakes again when that work ends.
 */
import type { BackgroundCount } from "./backgroundTasks.js";

export type SessionMark = "working" | "asking" | "background" | "done" | null;

/** The state word of a session that finished its turn with background work still running. */
export const BACKGROUND = "background";

/** How many background tasks a session is still waiting on. */
export function pendingTasks(background: BackgroundCount | null | undefined): number {
  return background ? background.shells + background.monitors : 0;
}

export function sessionMark(live: boolean, status: string | null, background?: BackgroundCount | null): SessionMark {
  if (!live) return null;
  if (status === "busy") return "working";
  if (status === "waiting") return "asking";
  return pendingTasks(background) > 0 ? "background" : "done";
}

/**
 * What a session that is not running is called.
 *
 * Not a state Claude Code reports — it writes nothing for a session with no process — so this is our
 * word, and "closed" is what it is: the conversation is on disk, nobody is holding it open.
 */
export const NOT_RUNNING = "closed";

/**
 * A project's state: the busiest thing happening inside it.
 *
 * A project is only ever as busy as its sessions, so the row says the same four words a session row
 * does — one glance down the project list, the same vocabulary.
 */
export function projectState(sessions: { live: boolean; status: string | null }[]): string {
  const live = sessions.filter((session) => session.live);
  if (!live.length) return NOT_RUNNING;
  if (live.some((session) => session.status === "busy")) return "busy";
  if (live.some((session) => session.status === "waiting")) return "waiting";
  return "idle";
}

/**
 * The word the mark shows when the pointer rests on it.
 *
 * Claude Code's own state name, or `background` for a finished turn with work still running; the
 * screen shows it through the `state.*` words of its language.
 */
export function statusLabel(live: boolean, status: string | null, background?: BackgroundCount | null): string {
  if (!live) return NOT_RUNNING;
  if (sessionMark(live, status, background) === "background") return BACKGROUND;
  return status && status.trim() ? status.trim() : "idle";
}
