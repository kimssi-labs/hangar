/**
 * Moving Claude Code's files from one project folder to another.
 *
 * A project's path lives only inside its transcripts (the `cwd` on their first lines), so a
 * transcript moved without rewriting would hand its new project the old path. The rewrite works on
 * bytes: nothing is decoded or re-encoded, and only the `"cwd":"…"` pairs change. Inside a JSON
 * string a quote is always escaped, so that byte sequence can only be a real `cwd` key.
 */
import { readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";

const TMP_EXT = ".tmp";
const CWD_KEY = '"cwd":';
const DRIVE = /^[A-Za-z]:/;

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
