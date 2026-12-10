/**
 * The session terminals that go down with Hangar and come back with it — the button beside the pin.
 *
 * When the window is minimised, the terminal window of every session running in one is minimised
 * too, and the windows taken down are remembered; when the window comes back, those windows come
 * back, and no others: one the user had minimised already stays down, one the user brought back in
 * the meantime is left alone.
 *
 * A session is a claude process; its window is found as the focus helper finds it (liveSession.ts),
 * minus the UI Automation: the session's console is attached for a moment, and a plain console's own
 * window is the one, while for a pseudo console (Windows Terminal) the window that OWNS the console
 * window is the terminal window holding the tab (measured: Windows Terminal sets that owner, and it
 * is the exact window even when one terminal process has several). Without either, the first
 * ancestor that is a terminal is taken when it shows exactly one window. Only terminals are touched:
 * a session in an editor's terminal pane does not take the editor down with it.
 *
 * Starting a helper costs 0.4 to 1.5 s on a desk with a security agent, which is what made the
 * terminals lag behind the window. So the windows are moved from here, through user32: a restore
 * brings back what was taken down at once, and a minimise first takes down the windows the sessions
 * were last found in, then runs the helper to find them again (a session started since, a tab
 * dragged to another window) and takes down what it adds. The helper runs only then, and when the
 * switch is turned on or the app starts with it on, to know the windows before the first minimise.
 */
import { execFile } from "node:child_process";
import { basename } from "node:path";

import { isTerminalHost, TERMINAL_HOSTS } from "../core/clipboardRules.js";
import { helperExecutable, type HelperSpec } from "./helpers.js";
import { handleCalls, nativeBinding, PROCESS_QUERY_LIMITED_INFORMATION } from "./native.js";

const HELPER_TIMEOUT_MS = 8000;

/** The helper's jobs, its first argument: find the sessions' windows, and also minimise them, or restore windows. */
export const TERMINALS_MODE = { find: "find", minimize: "minimize", restore: "restore" } as const;

/** The terminal hosts as .NET names a process: no extension, lower case. */
const HOST_NAMES = TERMINAL_HOSTS.map((host) => JSON.stringify(host.replace(/\.exe$/i, "").toLowerCase())).join(", ");

/**
 * Arguments: `find <pid>...`, `minimize <pid>...` or `restore <window>...`; output: one JSON line
 * with the windows it changed and, for find and minimize, each session's window as [pid, window]. C# 5 for the .NET Framework 4 compiler, as the other helpers. SW_MINIMIZE hands the
 * keyboard to the next window (a docked Hangar takes none, so the terminal may be the one holding
 * it); SW_SHOWNOACTIVATE brings a window back as it was, maximised included, without taking the
 * keyboard (measured). A window handed back is restored only while it is still a minimised terminal.
 */
export const TERMINALS_SOURCE = String.raw`
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

static class Program {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll")] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] struct PBI { public IntPtr Reserved1; public IntPtr Peb; public IntPtr Reserved2a; public IntPtr Reserved2b; public IntPtr UniqueProcessId; public IntPtr ParentProcessId; }
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h, int cls, ref PBI info, int size, out int ret);

  const int SW_MINIMIZE = 6;
  const int SW_SHOWNOACTIVATE = 4;
  const uint GW_OWNER = 4;
  const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  const int MAX_HOPS = 8;
  const string CONSOLE_CLASS = "ConsoleWindowClass";
  const string FIND = "${TERMINALS_MODE.find}";
  const string MINIMIZE = "${TERMINALS_MODE.minimize}";
  const string RESTORE = "${TERMINALS_MODE.restore}";
  static readonly string[] HOSTS = { ${HOST_NAMES} };

  static string ClassOf(IntPtr h) { var sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }

  static uint ParentOf(uint pid) {
    IntPtr h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (h == IntPtr.Zero) return 0;
    try {
      var pbi = new PBI(); int ret;
      if (NtQueryInformationProcess(h, 0, ref pbi, Marshal.SizeOf(pbi), out ret) != 0) return 0;
      return (uint)pbi.ParentProcessId.ToInt64();
    } finally { CloseHandle(h); }
  }

  static string NameOf(uint pid) {
    try { return Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant(); } catch (Exception) { return ""; }
  }

  static bool IsHost(uint pid) { return Array.IndexOf(HOSTS, NameOf(pid)) >= 0; }

  // A console window, or a window of one of the terminal programs.
  static bool IsTerminal(IntPtr h) {
    if (ClassOf(h) == CONSOLE_CLASS) return true;
    uint pid; GetWindowThreadProcessId(h, out pid);
    return IsHost(pid);
  }

  // Visible, captioned top-level windows owned by pid: the ones a person could see.
  static List<IntPtr> WindowsOf(uint pid) {
    var list = new List<IntPtr>();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint owner; GetWindowThreadProcessId(h, out owner);
      if (owner == pid && IsWindowVisible(h)) { var t = new StringBuilder(8); GetWindowText(h, t, 8); if (t.Length > 0) list.Add(h); }
      return true;
    }, IntPtr.Zero);
    return list;
  }

  // The terminal window the session runs in, or zero when there is none to be sure of.
  static IntPtr TerminalOf(uint pid) {
    IntPtr console = IntPtr.Zero;
    if (AttachConsole(pid)) { console = GetConsoleWindow(); FreeConsole(); }
    if (console != IntPtr.Zero) {
      if (ClassOf(console) == CONSOLE_CLASS) return console;
      IntPtr owner = GetWindow(console, GW_OWNER);
      if (owner != IntPtr.Zero && IsTerminal(owner)) return owner;
    }
    uint p = ParentOf(pid);
    for (int hops = 0; p != 0 && hops < MAX_HOPS; hops++) {
      if (IsHost(p)) {
        List<IntPtr> windows = WindowsOf(p);
        if (windows.Count == 1) return windows[0];
        if (windows.Count > 1) return IntPtr.Zero;
      }
      p = ParentOf(p);
    }
    return IntPtr.Zero;
  }

  // Each session's window, into 'found'; minimised too when 'minimize', and those listed in what it returns.
  static List<IntPtr> Minimize(string[] args, bool minimize, List<string> found) {
    var done = new List<IntPtr>();
    FreeConsole();                                  // ours, so that each session's can be attached
    for (int i = 1; i < args.Length; i++) {
      uint pid;
      if (!uint.TryParse(args[i], out pid)) continue;
      IntPtr window = TerminalOf(pid);
      if (window == IntPtr.Zero) continue;
      found.Add("[" + pid + "," + window.ToInt64() + "]");
      if (!minimize || done.Contains(window) || !IsWindowVisible(window) || IsIconic(window)) continue;
      ShowWindow(window, SW_MINIMIZE);
      done.Add(window);
    }
    return done;
  }

  // Back in the opposite order to the one they went down in.
  static List<IntPtr> Restore(string[] args) {
    var done = new List<IntPtr>();
    for (int i = args.Length - 1; i >= 1; i--) {
      long value;
      if (!long.TryParse(args[i], out value)) continue;
      IntPtr window = new IntPtr(value);
      if (!IsWindow(window) || !IsIconic(window) || !IsTerminal(window)) continue;
      ShowWindow(window, SW_SHOWNOACTIVATE);
      done.Add(window);
    }
    return done;
  }

  static int Main(string[] args) {
    var stdout = new StreamWriter(Console.OpenStandardOutput());
    string mode = args.Length > 0 ? args[0] : "";
    var found = new List<string>();
    List<IntPtr> done = mode == MINIMIZE || mode == FIND ? Minimize(args, mode == MINIMIZE, found)
      : mode == RESTORE ? Restore(args) : new List<IntPtr>();
    var parts = new List<string>();
    foreach (IntPtr window in done) parts.Add(window.ToInt64().ToString());
    stdout.Write("{\"windows\":[" + string.Join(",", parts.ToArray()) + "],\"found\":[" + string.Join(",", found.ToArray()) + "]}");
    stdout.Flush();
    return 0;
  }
}
`;

/** The terminals helper, for helpers.ts to build. */
export const TERMINALS_HELPER: HelperSpec = { source: TERMINALS_SOURCE, kind: "terminals", references: "System" };

/** What the helper said: the windows it changed, and the window each session was found in. */
export interface HelperAnswer {
  windows: number[];
  found: Map<number, number>;
}

const isHandle = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** The helper's answer, from its last line; nothing for output it does not recognise. */
export function parseAnswer(stdout: string): HelperAnswer {
  const answer: HelperAnswer = { windows: [], found: new Map() };
  try {
    const parsed = JSON.parse(stdout.trim().split(/\r?\n/).pop() ?? "") as { windows?: unknown; found?: unknown };
    if (Array.isArray(parsed.windows)) answer.windows = parsed.windows.filter(isHandle);
    if (Array.isArray(parsed.found)) {
      for (const pair of parsed.found) {
        if (Array.isArray(pair) && isHandle(pair[0]) && isHandle(pair[1])) answer.found.set(pair[0], pair[1]);
      }
    }
  } catch {
    /* nothing it said can be used */
  }
  return answer;
}

/** The windows the helper changed, from its last line; none for output it does not recognise. */
export function parseWindows(stdout: string): number[] {
  return parseAnswer(stdout).windows;
}

/** Run the helper under `cacheDir`, built on first use; its output, or "" when it could not run. */
export async function runHelper(cacheDir: string, args: string[]): Promise<string> {
  if (process.platform !== "win32") return "";
  const exe = await helperExecutable(cacheDir, TERMINALS_HELPER);
  if (!exe) return "";
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: HELPER_TIMEOUT_MS }, (error, stdout) => {
      if (error) console.error("[hangar] terminals helper:", error.message.trim().slice(0, 200));
      resolve(error ? "" : String(stdout));
    });
  });
}

/** Moving a window from here, without a helper. */
export interface WindowMoves {
  /** Minimise `window` if it is a terminal on screen; true when it went down. */
  minimize(window: number): boolean;
  /** Bring `window` back, without the keyboard, if it is still a minimised terminal. */
  restore(window: number): void;
}

const SW_SHOWNOACTIVATE = 4;
const SW_MINIMIZE = 6;
const CLASS_CHARS = 64;
const PATH_CHARS = 1024;
const CONSOLE_CLASS = "ConsoleWindowClass";

interface User32 {
  IsWindow(h: number): boolean;
  IsWindowVisible(h: number): boolean;
  IsIconic(h: number): boolean;
  ShowWindowAsync(h: number, cmd: number): boolean;
  GetClassNameW(h: number, buffer: Buffer, chars: number): number;
  GetWindowThreadProcessId(h: number, pid: number[]): number;
  OpenProcess(access: number, inherit: boolean, pid: number): number;
  QueryFullProcessImageNameW(handle: number, flags: number, buffer: Buffer, size: number[]): boolean;
  CloseHandle(handle: number): boolean;
}

/**
 * None of these blocks on the window's thread: ShowWindowAsync posts, so a terminal that hangs
 * cannot hang Hangar with it.
 */
const loadUser32 = nativeBinding<User32>("terminal windows", (koffi) => {
  const user32 = koffi.load("user32.dll");
  const kernel32 = koffi.load("kernel32.dll");
  return {
    IsWindow: user32.func("__stdcall", "IsWindow", "bool", ["intptr"]),
    IsWindowVisible: user32.func("__stdcall", "IsWindowVisible", "bool", ["intptr"]),
    IsIconic: user32.func("__stdcall", "IsIconic", "bool", ["intptr"]),
    ShowWindowAsync: user32.func("__stdcall", "ShowWindowAsync", "bool", ["intptr", "int"]),
    GetClassNameW: user32.func("__stdcall", "GetClassNameW", "int", ["intptr", "void *", "int"]),
    GetWindowThreadProcessId: user32.func("__stdcall", "GetWindowThreadProcessId", "uint32", ["intptr", koffi.out(koffi.pointer("uint32"))]),
    QueryFullProcessImageNameW: kernel32.func("__stdcall", "QueryFullProcessImageNameW", "bool", ["intptr", "uint32", "void *", koffi.inout(koffi.pointer("uint32"))]),
    ...handleCalls(kernel32),
  };
});

/** A console window, or a window of one of the terminal programs: the helper's IsTerminal, here. */
function isTerminal(w: User32, window: number): boolean {
  const name = Buffer.alloc(CLASS_CHARS * 2);
  const chars = w.GetClassNameW(window, name, CLASS_CHARS);
  if (name.toString("utf16le", 0, chars * 2) === CONSOLE_CLASS) return true;
  const pid = [0];
  w.GetWindowThreadProcessId(window, pid);
  const handle = pid[0] ? w.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid[0]) : 0;
  if (!handle) return false;
  try {
    const path = Buffer.alloc(PATH_CHARS * 2);
    const size = [PATH_CHARS];
    if (!w.QueryFullProcessImageNameW(handle, 0, path, size)) return false;
    return isTerminalHost(basename(path.toString("utf16le", 0, (size[0] ?? 0) * 2)));
  } finally {
    w.CloseHandle(handle);
  }
}

/** The moves through user32, or null off Windows and where it would not load. */
export function nativeMoves(): WindowMoves | null {
  const w = loadUser32();
  if (!w) return null;
  return {
    minimize(window) {
      if (!w.IsWindow(window) || !w.IsWindowVisible(window) || w.IsIconic(window) || !isTerminal(w, window)) return false;
      return w.ShowWindowAsync(window, SW_MINIMIZE);
    },
    restore(window) {
      if (w.IsWindow(window) && w.IsIconic(window) && isTerminal(w, window)) w.ShowWindowAsync(window, SW_SHOWNOACTIVATE);
    },
  };
}

/**
 * The windows taken down with Hangar, and the window each session was last found in.
 *
 * A restore brings back what is held at once, in the opposite order to the one it went down in. The
 * helper's minimise may still be running then; what it takes down after the window is back is
 * brought back as soon as it answers.
 */
export class TerminalWindows {
  private held: number[] = [];
  private known = new Map<number, number>();
  private down = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly run: (args: string[]) => Promise<string>, private readonly moves: WindowMoves | null) {}

  /** Find the windows these sessions run in, without moving them, so the first minimise is quick. */
  learn(pids: number[]): Promise<void> {
    return this.enqueue(async () => {
      if (pids.length) this.known = parseAnswer(await this.run([TERMINALS_MODE.find, ...pids.map(String)])).found;
    });
  }

  /** Minimise the terminals these sessions run in, and remember them. */
  minimize(pids: number[]): Promise<void> {
    if (!pids.length) return Promise.resolve();
    this.down = true;
    for (const pid of pids) {
      const window = this.known.get(pid);
      if (window && !this.held.includes(window) && this.moves?.minimize(window)) this.held.push(window);
    }
    return this.enqueue(async () => {
      const answer = parseAnswer(await this.run([TERMINALS_MODE.minimize, ...pids.map(String)]));
      this.known = answer.found;
      if (this.down) this.held = [...new Set([...this.held, ...answer.windows])];
      else await this.restoreNow(answer.windows);
    });
  }

  /** Bring back what was taken down, once. */
  restore(): Promise<void> {
    this.down = false;
    const windows = this.held;
    this.held = [];
    return this.bringBack(windows);
  }

  /** At once through user32; through the helper, after what it is already doing, where user32 is not to be had. */
  private bringBack(windows: number[]): Promise<void> {
    if (!windows.length) return Promise.resolve();
    return this.moves ? this.restoreNow(windows) : this.enqueue(() => this.restoreNow(windows));
  }

  private async restoreNow(windows: number[]): Promise<void> {
    if (!windows.length) return;
    if (!this.moves) {
      await this.run([TERMINALS_MODE.restore, ...windows.map(String)]);
      return;
    }
    for (const window of [...windows].reverse()) this.moves.restore(window);
  }

  private enqueue(step: () => Promise<void>): Promise<void> {
    this.queue = this.queue
      .then(step)
      .catch((error: unknown) => console.error("[hangar] terminals:", (error as Error).message));
    return this.queue;
  }
}
