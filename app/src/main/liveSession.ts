/**
 * A running session's process, seen from the window: bringing its terminal to the front, and taking
 * the session over when that process has no window to show.
 *
 * A live session is a claude process; what the user sees of it is the window of whatever hosts that
 * process — a Windows Terminal tab, a console window, VS Code. Windows knows the process, not the
 * window, so the helper walks the process's ancestry to the first one that owns a visible top-level
 * window, restores and raises it, and for Windows Terminal selects the tab as well: a tab's name is
 * the console title the session set, read by attaching to its console for a moment.
 *
 * The helper is a small C# program, compiled on first use with the compiler every Windows has (the
 * one behind PowerShell's Add-Type) and kept by source hash, then run directly: it needs EnumWindows
 * callbacks and UI Automation (COM), neither a fit for the one-native-call-at-a-time discipline the
 * dock keeps under koffi, and a PowerShell script doing the same took 7 s a run when started hidden
 * (2 s of that PowerShell's own start-up, 1 s its exit) against a double-click that wants an answer
 * now. Nothing has to be found on disk or unpacked from the archive: the source is this string.
 *
 * It is kept running between double-clicks (residentHelper.ts): starting it was most of what a
 * double-click waited on, 0.4 to 1.5 s a start on a desk with a security agent.
 */
import { spawn, spawnSync } from "node:child_process";
import type { Socket } from "node:net";

import { helperExecutable, type HelperSpec } from "./helpers.js";
import { nativeBinding } from "./native.js";
import { ResidentHelper, type LineProcess } from "./residentHelper.js";

export interface FocusOutcome {
  /** A window was found and raised. */
  found: boolean;
  /** Process the window belongs to (`WindowsTerminal`, `Code`, or `console` for a plain console window). */
  owner?: string;
  /** Windows Terminal only: the session's tab was selected too. */
  tab?: boolean;
  error?: string;
}

const HELPER_TIMEOUT_MS = 8000;
const STOP_TIMEOUT_MS = 5000;
/** The helper is let go after this long without a double-click. */
const HELPER_IDLE_MS = 120_000;

/**
 * The helper. Input: one session pid a line; output: one JSON line for each. Written for the C# 5
 * compiler of .NET Framework 4 — no interpolated strings, no `?.`, no expression-bodied members. `ShowWindow 9`
 * is SW_RESTORE. The tab is matched on the title less its first token when that token is one or two
 * symbols: the spinner glyph Claude Code puts in front (✳ ◐ ◑ …), which changes between two reads.
 */
export const FOCUS_SOURCE = String.raw`
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Automation;

static class Program {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll")] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetConsoleTitle(StringBuilder s, uint n);
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] struct PBI { public IntPtr Reserved1; public IntPtr Peb; public IntPtr Reserved2a; public IntPtr Reserved2b; public IntPtr UniqueProcessId; public IntPtr ParentProcessId; }
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h, int cls, ref PBI info, int size, out int ret);

  const int SW_RESTORE = 9;
  const uint GW_OWNER = 4;
  const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  const int MAX_HOPS = 8;
  const string TERMINAL_CLASS = "CASCADIA_HOSTING_WINDOW_CLASS";

  static string ClassOf(IntPtr h) { var sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }

  // The parent's pid, or 0. Limited query access is enough, even for a packaged app.
  static uint ParentOf(uint pid) {
    IntPtr h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (h == IntPtr.Zero) return 0;
    try {
      var pbi = new PBI(); int ret;
      if (NtQueryInformationProcess(h, 0, ref pbi, Marshal.SizeOf(pbi), out ret) != 0) return 0;
      return (uint)pbi.ParentProcessId.ToInt64();
    } finally { CloseHandle(h); }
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

  static string Strip(string s) { return Regex.Replace(s ?? "", @"^[^\p{L}\p{N}\s]{1,2}\s+", "").Trim(); }

  static string Quote(string s) { return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\""; }

  // The tab row, found breadth-first and shallow: the terminal's own text lives in the same tree, thousands of
  // elements deep, and a depth-first search from the window reads through it before reaching the tabs.
  static AutomationElement TabRow(AutomationElement root) {
    var walker = TreeWalker.ControlViewWalker;
    var level = new List<AutomationElement> { root };
    for (int depth = 0; depth < 8 && level.Count > 0; depth++) {
      var next = new List<AutomationElement>();
      foreach (var element in level) {
        for (var child = walker.GetFirstChild(element); child != null; child = walker.GetNextSibling(child)) {
          if (child.Current.ControlType == ControlType.Tab) return child;
          if (child.Current.ControlType != ControlType.Document && child.Current.ControlType != ControlType.Edit) next.Add(child);
        }
      }
      level = next;
    }
    return null;
  }

  // The tab named 'wanted' in the Windows Terminal window 'hwnd', or null.
  static AutomationElement TabIn(IntPtr hwnd, string wanted) {
    AutomationElement root = AutomationElement.FromHandle(hwnd);
    AutomationElement row = TabRow(root);
    var isTabItem = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem);
    foreach (AutomationElement item in (row ?? root).FindAll(TreeScope.Descendants, isTabItem)) {
      if (Strip(item.Current.Name) == wanted) return item;
    }
    return null;
  }

  // Select the tab named 'wanted' in the Windows Terminal window 'hwnd'; false when it has none.
  static bool SelectTab(IntPtr hwnd, string wanted) {
    AutomationElement item = TabIn(hwnd, wanted);
    if (item == null) return false;
    ((SelectionItemPattern)item.GetCurrentPattern(SelectionItemPattern.Pattern)).Select();
    return true;
  }

  static string ProcessOf(IntPtr h) {
    uint pid; GetWindowThreadProcessId(h, out pid);
    try { return Process.GetProcessById((int)pid).ProcessName; } catch (Exception) { return ""; }
  }

  static string Focus(uint pid) {
    // 1. The console title (what a Windows Terminal tab is named) and the console's own window.
    string title = ""; IntPtr consoleWindow = IntPtr.Zero;
    FreeConsole();                                  // ours, so that the session's can be attached
    if (AttachConsole(pid)) {
      var sb = new StringBuilder(1024); GetConsoleTitle(sb, 1024); title = sb.ToString();
      consoleWindow = GetConsoleWindow();
      FreeConsole();
    }
    // 2. The window to raise. A plain console's own; in Windows Terminal, the owner of the session's
    // pseudo console window, which is the very window holding its tab (measured, with several windows
    // in one Terminal process); else one of the first ancestor's visible windows, searched for the tab.
    // The tab is selected while the window is still in the background: measured, UI Automation calls
    // against a window that has just been activated wait about two seconds each, in the background 60 ms.
    IntPtr target = IntPtr.Zero; string owner = ""; bool tab = false;
    string wanted = Strip(title);
    IntPtr host = consoleWindow == IntPtr.Zero ? IntPtr.Zero : GetWindow(consoleWindow, GW_OWNER);
    if (consoleWindow != IntPtr.Zero && ClassOf(consoleWindow) == "ConsoleWindowClass" && IsWindowVisible(consoleWindow)) {
      target = consoleWindow; owner = "console";
    } else if (host != IntPtr.Zero && ClassOf(host) == TERMINAL_CLASS && IsWindowVisible(host)) {
      target = host; owner = ProcessOf(host);
      tab = wanted.Length > 0 && SelectTab(host, wanted);
    } else {
      uint p = pid;
      for (int hops = 0; p != 0 && hops < MAX_HOPS; hops++) {
        var windows = WindowsOf(p);
        if (windows.Count > 0) {
          owner = ProcessOf(windows[0]);
          target = windows[0];
          if (wanted.Length > 0) {
            foreach (IntPtr candidate in windows) {
              if (ClassOf(candidate) != TERMINAL_CLASS || !SelectTab(candidate, wanted)) continue;
              target = candidate; tab = true;
              break;
            }
          }
          break;
        }
        p = ParentOf(p);
      }
    }
    if (target == IntPtr.Zero) return "{\"found\":false}";
    // 3. Raise it.
    if (IsIconic(target)) ShowWindow(target, SW_RESTORE);
    SetForegroundWindow(target);
    return "{\"found\":true,\"owner\":" + Quote(owner) + ",\"tab\":" + (tab ? "true" : "false") + "}";
  }

  // One session's pid a line, one answer a line, until the input ends. The streams are taken before
  // any console is attached, so attaching one never redirects them.
  static int Main(string[] args) {
    var stdout = new StreamWriter(Console.OpenStandardOutput());
    var stdin = new StreamReader(Console.OpenStandardInput());
    string line;
    while ((line = stdin.ReadLine()) != null) {
      uint pid; string answer;
      try { answer = uint.TryParse(line.Trim(), out pid) ? Focus(pid) : "{\"found\":false}"; }
      catch (Exception e) { answer = "{\"found\":false,\"error\":" + Quote(e.GetType().Name + ": " + e.Message) + "}"; }
      stdout.WriteLine(answer.Replace("\r", " ").Replace("\n", " "));
      stdout.Flush();
    }
    return 0;
  }
}
`;

/** The focus helper, for helpers.ts to build. */
export const FOCUS_HELPER: HelperSpec = { source: FOCUS_SOURCE, kind: "focus", references: "UIAutomationClient, UIAutomationTypes" };

/** What the helper's output means; the outcome is its last non-empty line. */
export function parseOutcome(stdout: string): FocusOutcome {
  const line = stdout.trim().split(/\r?\n/).pop() ?? "";
  try {
    const parsed = JSON.parse(line) as Partial<FocusOutcome>;
    return {
      found: parsed.found === true,
      ...(parsed.owner ? { owner: parsed.owner } : {}),
      ...(parsed.tab !== undefined ? { tab: Boolean(parsed.tab) } : {}),
      ...(parsed.error ? { error: String(parsed.error) } : {}),
    };
  } catch {
    return { found: false, error: `unexpected helper output: ${line.slice(0, 120)}` };
  }
}

/**
 * Lets the helper take the foreground. Asked by Hangar, which holds it at a double-click; without it
 * Windows may only flash the session's taskbar button instead of raising its window.
 */
const allowForeground = nativeBinding("AllowSetForegroundWindow", (koffi) =>
  koffi.load("user32.dll").func("__stdcall", "AllowSetForegroundWindow", "bool", ["uint32"]) as (pid: number) => boolean);

/** The running helper, for the folder it is built in. */
let resident: { cacheDir: string; helper: ResidentHelper } | null = null;

function residentFor(cacheDir: string): ResidentHelper {
  if (resident?.cacheDir !== cacheDir) {
    resident?.helper.stop();
    resident = { cacheDir, helper: new ResidentHelper(() => startHelper(cacheDir), { idleMs: HELPER_IDLE_MS, answerMs: HELPER_TIMEOUT_MS }) };
  }
  return resident.helper;
}

/** The helper, started; nothing of it keeps Hangar from exiting, and its input ending ends it. */
async function startHelper(cacheDir: string): Promise<LineProcess | null> {
  const exe = await helperExecutable(cacheDir, FOCUS_HELPER);
  if (!exe) return null;
  const child = spawn(exe, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  child.unref();
  (child.stdin as unknown as Socket).unref?.();
  (child.stdout as unknown as Socket).unref?.();
  return child;
}

/** Bring the window of the session running as `pid` to the front. Windows only; elsewhere nothing is found. */
export async function focusSession(pid: number, cacheDir: string): Promise<FocusOutcome> {
  if (process.platform !== "win32") return { found: false };
  const answer = await residentFor(cacheDir).ask(String(pid), (helperPid) => allowForeground()?.(helperPid));
  return answer === null ? { found: false, error: "the focus helper did not answer" } : parseOutcome(answer);
}

/** Let the focus helper go now rather than after its quiet time. */
export function stopFocusHelper(): void {
  resident?.helper.stop();
  resident = null;
}

/** End the session's process and everything it started. True when it is gone. */
export function stopSession(pid: number): boolean {
  if (process.platform !== "win32") {
    try {
      process.kill(pid);
      return true;
    } catch {
      return false;
    }
  }
  return spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, timeout: STOP_TIMEOUT_MS }).status === 0;
}
