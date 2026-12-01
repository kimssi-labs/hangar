/**
 * Moving Claude Code's files from one project folder to another.
 *
 * A project's path lives only inside its transcripts (the `cwd` on their first lines), so a
 * transcript moved without rewriting would hand its new project the old path. The rewrite works on
 * bytes: nothing is decoded or re-encoded, and only the `"cwd":"…"` pairs change. Inside a JSON
 * string a quote is always escaped, so that byte sequence can only be a real `cwd` key.
 */
import { existsSync, realpathSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rename, rm, rmdir, stat, utimes, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";

const TMP_EXT = ".tmp";
const TRANSCRIPT_EXT = ".jsonl";
/** Folders and files copied with their times, so nothing reads as touched just now. */
const COPY = { recursive: true, preserveTimestamps: true } as const;
const CWD_KEY = '"cwd":';
const DRIVE = /^[A-Za-z]:/;

/**
 * A path as the filesystem itself spells it, or as given when it is not there.
 *
 * Folder identity is decided by this, never by comparing strings: on Windows `-MyProj` and
 * `-myproj` are one folder, and treating them as two merged a project into itself and then
 * removed "the old folder", which was the project.
 */
export function onDisk(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

/** The spellings of a path a transcript may carry: Windows writes the drive letter either way. */
function spellings(cwd: string): string[] {
  if (!DRIVE.test(cwd)) return [cwd];
  const rest = cwd.slice(1);
  return [...new Set([cwd[0]!.toUpperCase() + rest, cwd[0]!.toLowerCase() + rest])];
}

/** `bytes` with every `"cwd":<fromCwd>` turned into `"cwd":<toCwd>`. */
export function replaceCwd(bytes: Buffer, fromCwd: string, toCwd: string): Buffer {
  const to = Buffer.from(CWD_KEY + JSON.stringify(toCwd));
  let out = bytes;
  for (const spelling of spellings(fromCwd)) {
    const from = Buffer.from(CWD_KEY + JSON.stringify(spelling));
    const parts: Buffer[] = [];
    let start = 0;
    for (let at = out.indexOf(from); at >= 0; at = out.indexOf(from, start)) {
      parts.push(out.subarray(start, at), to);
      start = at + from.length;
    }
    if (parts.length) out = Buffer.concat([...parts, out.subarray(start)]);
  }
  return out;
}

/**
 * Copy a transcript to `dst` with its `cwd` rewritten; `fromCwd` null copies it as it is.
 *
 * Written beside the target and renamed into place, so `dst` is either whole or absent. The mtime
 * is the source's: the list sorts by it, and a moved session is not a session used just now.
 */
export async function rewriteTranscript(src: string, dst: string, fromCwd: string | null, toCwd: string): Promise<void> {
  // ponytail: whole file in memory (largest seen: 48 MB); stream it if transcripts reach hundreds of MB.
  const [bytes, st] = await Promise.all([readFile(src), stat(src)]);
  const tmp = dst + TMP_EXT;
  try {
    await writeFile(tmp, fromCwd === null ? bytes : replaceCwd(bytes, fromCwd, toCwd));
    await utimes(tmp, st.atime, st.mtime);
    await rename(tmp, dst);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}

/** What a move could not finish: originals still there because removing them failed. */
export interface MoveOutcome { leftovers: string[] }

/**
 * Move sessions — each `<id>.jsonl` with its `<id>/` folder — from `fromDir` to `toDir`.
 *
 * Everything is in place before any original is removed: a failure on the way removes what was
 * made and leaves the originals as they were. Two paths that encode to one folder (`C:\a b` and
 * `C:\a-b`) are the same folder, and the transcripts are rewritten where they are.
 */
export async function moveTranscripts(
  ids: string[], fromDir: string, toDir: string, fromCwd: string | null, toCwd: string,
): Promise<MoveOutcome> {
  const inPlace = onDisk(fromDir) === onDisk(toDir);
  const taken = inPlace ? undefined : ids.find((id) => existsSync(join(toDir, id + TRANSCRIPT_EXT)) || existsSync(join(toDir, id)));
  if (taken) throw new Error(`Session ${taken} is already there.`);
  const created = !existsSync(toDir);
  await mkdir(toDir, { recursive: true });
  const made: string[] = [];
  try {
    for (const id of ids) {
      const dst = join(toDir, id + TRANSCRIPT_EXT);
      // ponytail: in place there is nothing to roll back to; a failure part way leaves some rewritten.
      await rewriteTranscript(join(fromDir, id + TRANSCRIPT_EXT), dst, fromCwd, toCwd);
      if (inPlace) continue;
      made.push(dst);
      const sidecar = join(fromDir, id);
      if (existsSync(sidecar)) {
        made.push(join(toDir, id));
        await cp(sidecar, join(toDir, id), COPY);
      }
    }
  } catch (error) {
    await Promise.all(made.map((path) => rm(path, { recursive: true, force: true })));
    if (created) await rmdir(toDir).catch(() => undefined);           // only while empty
    throw error;
  }
  if (inPlace) return { leftovers: [] };
  const leftovers: string[] = [];
  for (const id of ids) {
    for (const path of [join(fromDir, id + TRANSCRIPT_EXT), join(fromDir, id)]) {
      try {
        await rm(path, { recursive: true, force: true });
      } catch {
        leftovers.push(path);
      }
    }
  }
  return { leftovers };
}

/**
 * Copy a project's memory into another's. A name both have keeps the target's file; the old one is
 * saved beside it as `<name>.from-<tag><ext>`, or `<name>.from-<tag>-2<ext>` and on when an earlier
 * merge already saved one: no file is ever overwritten. The caller removes the old folder afterwards.
 */
export async function mergeMemory(fromMem: string, toMem: string, tag: string): Promise<void> {
  if (!existsSync(fromMem)) return;
  await mkdir(toMem, { recursive: true });
  for (const name of await readdir(fromMem)) {
    const ext = extname(name);
    let target = name;
    for (let n = 1; existsSync(join(toMem, target)); n += 1) {
      target = `${basename(name, ext)}.from-${tag}${n > 1 ? `-${n}` : ""}${ext}`;
    }
    await cp(join(fromMem, name), join(toMem, target), COPY);
  }
}
