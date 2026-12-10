/**
 * The sessions running right now, across every project, in the order the person needs them: the
 * ones asking something first, then the finished ones, then those waiting on background work they
 * started, then those still answering.
 *
 * A windowless run (`claude -p`, the Agent SDK) is left out: it has no terminal to bring forward and
 * nobody to ask. Within a state the order is fixed by project and name rather than by time, so a row
 * stays where it was while its neighbours keep their state.
 */
import { sessionMark, type SessionMark } from "./sessionMark.js";
import type { ProjectInfo, SessionInfo } from "./types.js";

export interface LiveEntry {
  project: ProjectInfo;
  session: SessionInfo;
}

/** Which mark comes first: the lower, the sooner the person is needed. */
const ATTENTION: Record<Exclude<SessionMark, null>, number> = { asking: 0, done: 1, background: 2, working: 3 };

function rank(session: SessionInfo): number {
  const mark = sessionMark(session.live, session.status, session.background);
  return mark ? ATTENTION[mark] : Number.MAX_SAFE_INTEGER;
}

export function liveBoard(projects: ProjectInfo[]): LiveEntry[] {
  const entries = projects.flatMap((project) => project.sessions
    .filter((session) => session.live && !session.headless)
    .map((session) => ({ project, session })));
  return entries.sort((a, b) => rank(a.session) - rank(b.session)
    || a.project.name.localeCompare(b.project.name)
    || a.session.title.localeCompare(b.session.title));
}

/** How many of these sessions are waiting for an answer from the person. */
export function askingCount(entries: LiveEntry[]): number {
  return entries.filter((entry) => sessionMark(entry.session.live, entry.session.status, entry.session.background) === "asking").length;
}
