/**
 * The Electron main process: the shell.
 *
 * One window and the loading window before it, the caption buttons, the settings answer composed
 * from every feature's slice, and the features themselves — each registered here on the bridge and
 * living in its own folder under `src/features`. All the reading and the command building live in
 * `src/core`, which is why this file is mostly wiring: the parts worth testing are tested without
 * Electron.
 */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { app, BrowserWindow, ipcMain, Menu, Notification, screen, shell } from "electron";

import { wire } from "../bridge/build.js";
import type { MainContext } from "../bridge/context.js";
import { ConfigStore } from "../core/config.js";
import { MENU_SEPARATOR } from "../core/constants.js";
import { CLAUDE_HOME_ENV, claudeHome } from "../core/paths.js";
import { Store } from "../core/store.js";
import { followTheme, resolveTheme, surfaceFor, WindowChrome, withoutFrame } from "./chrome.js";
import { register as registerArtifacts } from "../features/artifacts/main.js";
import { register as registerClipboard } from "../features/clipboard/main.js";
import { register as registerDock } from "../features/dock/main.js";
import { register as registerFiles } from "../features/files/main.js";
import { register as registerGit } from "../features/git/main.js";
import { register as registerMetrics } from "../features/metrics/main.js";
import { register as registerProjects } from "../features/projects/main.js";
import { register as registerSettings } from "../features/settings/main.js";
import { register as registerSkills } from "../features/skills/main.js";
import { register as registerUpdates } from "../features/updates/main.js";
import { register as registerUsage } from "../features/usage/main.js";
import { openingRect } from "../core/windowPlacement.js";
import { which } from "./executables.js";
import { helpersDir } from "./helpers.js";
import { stopFocusHelper } from "./liveSession.js";
import { nativeMoves, runHelper, TerminalWindows } from "./terminalWindows.js";
import { CHANNEL, PAGES, type ActionResult, type AppInfo, type MenuItemSpec, type PageName, type WindowCommand, type WindowState } from "./ipc.js";

const DEV_SERVER = "http://localhost:5273";
const WINDOW = { width: 1180, height: 760, minWidth: 420, minHeight: 320 } as const;
/** Small enough to read at a glance, large enough for the longest step. */
const SPLASH = { width: 380, height: 96 } as const;
/** How long the app waits for its own first paint before showing the window regardless. */
const FIRST_PAINT_CAP_MS = 4000;
/** How long the app waits for the loading window to paint before getting on with it. */
const SPLASH_PAINT_CAP_MS = 450;
/** How long the loading window may wait for its first paint before it is shown regardless. */
const SPLASH_SHOW_CAP_MS = 1500;
/**
 * Set by the test suite: the window appears without taking the foreground.
 *
 * The suite starts the app dozens of times while someone works at the same desk, and every window
 * that took the foreground cancelled whatever that person was dragging in another window or
 * selecting in a terminal (measured: nine foreground changes in 25 s of one run).
 */
const NO_ACTIVATE_ENV = "HANGAR_NO_ACTIVATE";

/** Show a window: as any window is shown, or without taking the foreground under the test suite. */
function reveal(target: BrowserWindow): void {
  if (process.env[NO_ACTIVATE_ENV]) target.showInactive();
  else target.show();
}
/** Whether the session terminals can go down with the window here: the helper is Windows' own. */
const TERMINALS_SUPPORTED = process.platform === "win32";
/** How long after start-up the session terminals are first found, when the button is on: off the start-up path. */
const TERMINALS_WARMUP_MS = 10_000;
/** Electron's indeterminate value for the taskbar progress; -1 clears it. */
const TASKBAR_BUSY = 2;
const TASKBAR_IDLE = -1;
/**
 * The loading window: shown first, alone, and closed when the app is ready to take over.
 *
 * Shown on its first paint, not at construction: shown at once it was an empty dark panel for as long
 * as its renderer took to start (reported), and only then did "Starting…" appear. The page's own
 * text is in its first frame, so it now appears with its words, and each step replaces them. The
 * app's own window is not created until this one has painted, because two renderers starting at
 * once is what made the loading window arrive at the end of the loading it was meant to explain.
 */
function openSplash(): void {
  try {
    splash = new BrowserWindow({
      ...SPLASH,
      show: false,
      frame: false,
      resizable: false,
      skipTaskbar: false,
      alwaysOnTop: true,
      center: true,
      title: "Hangar",
      icon: join(__dirname, "..", "..", "build", process.platform === "win32" ? "icon.ico" : "icon.png"),
      backgroundColor: surfaceFor(config.ui().theme),   // the page's own, so it is painted the instant it appears
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    splash.setMenu(null);
    splash.setProgressBar(TASKBAR_BUSY);
    const theme = resolveTheme(config.ui().theme);
    // A slow first paint still gets a window, with whatever it has by then.
    const showAnyway = setTimeout(() => { if (splash && !splash.isDestroyed()) reveal(splash); }, SPLASH_SHOW_CAP_MS);
    // When it was made, painted and shown, kept where a test (or a debugger) can read them: the
    // order is the whole point, and it is over before anything outside the process can look. On a
    // slow machine the cap above shows it before its paint is reported, which is the fallback, not
    // the bug (shown the moment it was made); `capMs` lets a reader tell the two apart.
    const timeline = { created: Date.now(), painted: 0, shown: 0, capMs: SPLASH_SHOW_CAP_MS };
    (globalThis as { hangarSplash?: typeof timeline }).hangarSplash = timeline;
    splash.once("show", () => { timeline.shown = Date.now(); });
    splash.once("ready-to-show", () => {
      timeline.painted = Date.now();
      clearTimeout(showAnyway);
      if (splash && !splash.isDestroyed()) reveal(splash);
    });
    void splash.loadFile(join(__dirname, "..", "renderer", "splash.html"));
    // On `dom-ready`, before the first paint: the theme and the current step are in the first frame.
    splash.webContents.once("dom-ready", () => {
      void splash?.webContents
        .executeJavaScript(`document.documentElement.dataset.theme = ${JSON.stringify(theme)};`)
        .catch(() => undefined);
      splashSays(pendingStep);
    });
  } catch (error) {
    console.error("[hangar] splash unavailable:", (error as Error).message);
    splash = null;
  }
}

/**
 * Resolves when the loading window has its content, or after `capMs` if it is being slow.
 *
 * `dom-ready` rather than `did-finish-load`: the panel is painted from the parsed document, and
 * waiting for the last subresource is time the app could have spent starting.
 */
function splashReady(capMs: number): Promise<void> {
  if (!splash || splash.isDestroyed()) return Promise.resolve();
  if (!splash.webContents.isLoading()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, capMs);
    splash?.webContents.once("dom-ready", done);
  });
}

/** What the app is doing, named in the loading window. */
function splashSays(step: string): void {
  pendingStep = step;
  if (!splash || splash.isDestroyed()) return;
  void splash.webContents
    .executeJavaScript(`{ const el = document.getElementById("step"); if (el) el.textContent = ${JSON.stringify(step)}; }`)
    .catch(() => {
      /* the page may not have parsed yet; the next step will say the same thing */
    });
}

function closeSplash(): void {
  if (splash && !splash.isDestroyed()) {
    splash.setProgressBar(TASKBAR_IDLE);
    splash.destroy();
  }
  splash = null;
}

/** What the caption buttons should show right now. */
function windowState(): WindowState {
  return {
    maximized: window ? !window.isDestroyed() && window.isMaximized() : false,
    onTop: window ? !window.isDestroyed() && window.isAlwaysOnTop() : false,
    withTerminals: TERMINALS_SUPPORTED ? config.ui().minimizeTerminals : null,
  };
}

function pushWindowState(): void {
  if (!window || window.isDestroyed()) return;
  window.webContents.send(CHANNEL.windowStatePush, windowState());
}

const config = new ConfigStore();
const store = new Store(undefined, { config });
/** The session terminals taken down with the window, to bring back with it. */
const terminals = new TerminalWindows((args) => runHelper(helpersDir(), args), nativeMoves());

/**
 * What a feature's main side may reach, and the plumbing it registers through.
 *
 * Built before the window exists, which is why `window` is a getter: the closures read the
 * variable when they are called, not now. Nothing else about the shared state is handed out — a
 * feature that needs more asks for it here, and gets it only once a second feature does too.
 */
const context: MainContext = {
  window: () => window,
  config,
  store,
  notify: (text) => window?.webContents.send(CHANNEL.toast, text),
};
const wiring = wire(ipcMain, (channel, value) => window?.webContents.send(channel, value));
// Every feature registers here, at module level, and each hands back the one thing the rest of main
// may still ask of it. Where two need each other — usage answers into the settings payload, and
// asks for it back — the reference is a closure, read when called, after both exist.
const usageFeature = registerUsage(context, wiring);
// The list every other feature reads, registered first: metrics asks it which sessions run, git
// asks it for rows. Its one dependency points the other way — "the running set may have changed" —
// and goes through main, so projects never imports metrics. Called at scan time, once both exist.
const projectsFeature = registerProjects(context, wiring, {
  scanned: () => metricsFeature.retarget(),
  closeWindow: () => {
    closeAnswered = true;
    if (window && !window.isDestroyed()) window.close();
  },
});
// Module level for the same reason: the monitor starts at ready and stops at quit, both outside
// registerIpc. The sessions worth measuring are projects' knowledge, handed over as a function.
const metricsFeature = registerMetrics(context, wiring, { targets: projectsFeature.liveTargets });
// Likewise: armed at ready, released at quit, and the settings payload asks whether the shortcut
// took. The desktop notification is the shell's, handed over.
const clipboardFeature = registerClipboard(context, wiring, { announce });
// The window itself stays the shell's; dock borrows it through the context and hands back the one
// thing that is the shell's to do — giving an undocked window a window's shape.
const dockFeature = registerDock(context, wiring, {
  settingsPayload: () => settingsFeature.payload(),
  pushSettings: () => settingsFeature.push(),
  placeFloating,
});
const updatesFeature = registerUpdates(context, wiring);
// Git depends on the project rows, and says so: these are handed over rather than reached for.
const gitFeature = registerGit(context, wiring, { findProject: projectsFeature.find, rescan: projectsFeature.scan, which });
registerFiles(wiring);
registerSkills(wiring);
registerArtifacts(wiring);
// Last, because it composes the others' slices. What a saved section sets in motion is decided here,
// where every feature is in view — settings itself knows the config store and nothing else.
const settingsFeature = registerSettings(context, wiring, {
  slices: () => ({
    ...dockFeature.slice(),
    pasteHotkeyActive: clipboardFeature.active(),
    usage: usageFeature.state(),
    gitAvailable: Boolean(which("git")),
  }),
  applied: (patch) => {
    if (patch.dock) dockFeature.save(patch.dock);
    if (patch.git) {
      void projectsFeature.scan();                 // the rows gain or lose their git line at once
      gitFeature.restartSweep();                   // and the timer starts, stops or re-arms with it
    }
    if (patch.updates) updatesFeature.setConfig(patch.updates);   // the timer starts, stops or re-arms with it
    if (patch.launch) clipboardFeature.rearm();   // the shortcut, and the automatic path, may have changed
    if (patch.ui) {
      window?.webContents.setZoomFactor(config.ui().zoom);
      if (config.ui().monitor) metricsFeature.start();
      else void metricsFeature.stop();
      chrome?.theme(config.ui().theme);            // Chromium's frame and a band's border follow the page
    }
  },
});
let window: BrowserWindow | null = null;
/**
 * Whether a close may go ahead without asking about running sessions: the question was answered,
 * or the app is quitting on its own (an update installing, `app.quit()`), or Windows is ending the
 * session — a question then would hold up a shutdown nobody is there to answer.
 */
let closeAnswered = false;
let windowsEnding = false;
/** The window's frame — its look is kept by this, not by whoever last touched the window. */
let chrome: WindowChrome | null = null;
let splash: BrowserWindow | null = null;
/** Start-up is over and the window is on screen — before that a second launch has nothing to raise. */
let shown = false;
/** The step named before the loading page had parsed, so it is not lost. */
let pendingStep = "Starting…";

/**
 * Give an undocked window a window's shape and place, wholly on screen.
 *
 * `release()` only gives the reservation back: the window itself stayed exactly where the band
 * was — a strip pressed against a screen edge, half of it sometimes past it. The remembered
 * floating rectangle comes back when there is one; otherwise the default size, centred on the
 * display the band was on. Either way the result is clamped inside that display's work area.
 */
function placeFloating(): void {
  if (!window || window.isDestroyed()) return;
  // The default lands on the display the band was on, not on the primary one.
  const here = screen.getDisplayMatching(window.getBounds()).workArea;
  window.setBounds(openingRect(config.ui().window, screen.getAllDisplays().map((d) => d.workArea), here, WINDOW));
}

async function createWindow(): Promise<void> {
  // Reopen where it was left, fitted to a screen that is here now (core/windowPlacement.ts): a
  // rectangle saved on a big monitor opened past the edge of a smaller one, buttons out of reach.
  const opening = openingRect(config.ui().window, screen.getAllDisplays().map((d) => d.workArea),
    screen.getPrimaryDisplay().workArea, WINDOW);

  window = new BrowserWindow({
    ...WINDOW,
    // Hidden until it has something to show: the loading window is on screen meanwhile, and a
    // half-drawn app appearing before it is ready is worse than a moment more of the splash.
    show: false,
    backgroundColor: surfaceFor(config.ui().theme),   // the page's own, so it is painted the instant it appears
    title: "Hangar",
    autoHideMenuBar: true,
    // Docked, a title bar is a strip of the band that shows nothing. The caption buttons are drawn
    // over our own header instead, so the window fills its reservation edge to edge.
    // No system overlay either: the buttons are drawn in the header, because the middle one has to
    // say "restore" while docked, which the platform has no way of knowing.
    titleBarStyle: "hidden",
    icon: join(__dirname, "..", "..", "build", process.platform === "win32" ? "icon.ico" : "icon.png"),
    webPreferences: {
      preload: join(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      zoomFactor: config.ui().zoom,                 // the size chosen last run, from the first paint
    },
  });
  // Restored with the same call that measured them. Passing a saved rectangle as constructor
  // options came back three pixels wider: the constructor and `setBounds` do not agree about the
  // invisible resize border, and a window that grows a little on every run is a bug people notice.
  window.setBounds(opening);
  // The pin is remembered: a window kept on top yesterday is kept on top today.
  if (config.ui().alwaysOnTop) window.setAlwaysOnTop(true);

  chrome = new WindowChrome(window);
  chrome.theme(config.ui().theme);
  dockFeature.attach(window, chrome);
  window.on("maximize", pushWindowState);
  window.on("unmaximize", pushWindowState);
  window.on("restore", pushWindowState);
  // The session terminals go down with the window when the button beside the pin says so, and what
  // went down comes back with it whatever the button says by then.
  window.on("minimize", () => {
    if (TERMINALS_SUPPORTED && config.ui().minimizeTerminals) void terminals.minimize(projectsFeature.terminalPids());
  });
  window.on("restore", () => { void terminals.restore(); });

  // `close` and not `closed`: the reservation is removed while the window still exists, and
  // without waiting, because nothing waits for us once the process starts shutting down. Closing the
  // window is leaving, and `leave` goes first so its watchdog covers a stall anywhere from here on.
  window.on("query-session-end", () => { windowsEnding = true; });
  window.on("close", (event) => {
    // Closed by a person while sessions run in terminals: asked first whether to close them too
    // (projects feature). The window is brought up for the question, which a close from the taskbar
    // of a minimised window would otherwise ask out of sight.
    if (!closeAnswered && !windowsEnding && window && projectsFeature.askClosing()) {
      event.preventDefault();
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
      return;
    }
    if (process.platform === "win32") void leave();
    // Docked, the bounds are the band's, not the user's choice — do not remember those. Remembered
    // without the frame (see withoutFrame): measured otherwise, the window grew two DIP a launch at 125 %.
    if (window && !dockFeature.isDocked() && !window.isMinimized()) {
      config.saveUi({ ...config.ui(), window: withoutFrame(window.getNormalBounds(), window.getBounds(), window.getContentBounds()) });
    }
    dockFeature.releaseSync();
  });
  window.on("closed", () => {
    window = null;
  });

  // Subscribed BEFORE loading: `ready-to-show` fires during the load, and a listener attached
  // afterwards waits for an event that has already happened — which is start-up hanging forever.
  const firstPaint = new Promise<void>((resolve) => window?.once("ready-to-show", () => resolve()));

  const devUrl = process.env["HANGAR_DEV"] ? DEV_SERVER : null;
  const loaded = devUrl
    ? window.loadURL(devUrl)
    : window.loadFile(join(__dirname, "..", "renderer", "index.html"));

  await loaded;
  // `ready-to-show` is the renderer's first paint: React has run, so what appears is the app. The
  // cap is a safety net — a window that never reports a paint must not keep the app behind a splash.
  await Promise.race([
    firstPaint,
    new Promise<void>((resolve) => setTimeout(resolve, FIRST_PAINT_CAP_MS)),
  ]);
  await dockFeature.restore();
}

/** A desktop notification: the only feedback that reaches a user working in another window. */
function announce(title: string, body: string): void {
  if (!Notification.isSupported()) return;
  try {
    new Notification({ title, body, silent: true }).show();
  } catch {
    /* a machine with notifications switched off is not a failure worth reporting */
  }
}

/** The shell's own handlers: the window, its menus and pages, and what the app is. */
function registerIpc(): void {
  /** A right-click menu — the OS's own, so it looks and behaves like every other one on the machine. */
  ipcMain.handle(CHANNEL.contextMenu, (event, items: MenuItemSpec[]) => new Promise<string | null>((resolve) => {
    const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const menu = Menu.buildFromTemplate(items.map((item) => (item.id === MENU_SEPARATOR
      ? { type: "separator" as const }
      : {
        label: item.label,
        enabled: item.enabled !== false,
        type: item.checked === undefined ? ("normal" as const) : ("checkbox" as const),
        checked: item.checked,
        click: () => resolve(item.id),
      })));
    // Closed without a choice. The close callback can run before a click lands, so it waits a beat;
    // a promise settles once, so whichever comes first is the answer.
    menu.popup({ window: owner, callback: () => setTimeout(() => resolve(null), 100) });
  }));

  ipcMain.handle(CHANNEL.openPage, async (_event, page: PageName): Promise<ActionResult> => {
    const url = PAGES[page];
    if (!url) return { ok: false };
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle(CHANNEL.windowState, () => windowState());

  ipcMain.handle(CHANNEL.windowCommand, async (_event, command: WindowCommand) => {
    if (!window || window.isDestroyed()) return windowState();
    if (command === "minimize") dockFeature.minimize();
    else if (command === "close") window.close();
    else if (command === "pin") {
      const onTop = !window.isAlwaysOnTop();
      window.setAlwaysOnTop(onTop);
      config.saveUi({ ...config.ui(), alwaysOnTop: onTop });
    }
    else if (command === "terminals") {
      if (TERMINALS_SUPPORTED) {
        const withTerminals = !config.ui().minimizeTerminals;
        config.saveUi({ ...config.ui(), minimizeTerminals: withTerminals });
        if (withTerminals) void terminals.learn(projectsFeature.terminalPids());
      }
    }
    else {
      // Maximise means fill the screen, and never the band: a docked window gives the edge back
      // first. Main asks dock for that here, as the place the two are composed.
      await dockFeature.undockForMaximize();
      if (window.isMaximized()) window.unmaximize();
      else window.maximize();
    }
    pushWindowState();
    return windowState();
  });

  ipcMain.handle(CHANNEL.appInfo, (): AppInfo => ({
    // app.getLocale() is the OS's own choice, which is what an unset language should follow.
    locale: app.getLocale(),
    version: app.getVersion(),
  }));
}

/**
 * How often the live-session registry is read for a session that changed hands.
 *
 * Cheap — a readdir and a few small files — and independent of the page, which Chromium throttles
 * once the window is minimised or covered (measured: the swap went unnoticed for minutes that way).
 */
const REGISTRY_WATCH_MS = 10_000;
let registryTimer: NodeJS.Timeout | null = null;

function watchRegistry(): void {
  // Where the scan runs, which owns the links file: two writers of it would undo each other.
  projectsFeature.watchRegistry();
  registryTimer = setInterval(() => projectsFeature.watchRegistry(), REGISTRY_WATCH_MS);
}

/** Start-up, once the platform is ready: splash, scan, window, monitor. */
async function start(): Promise<void> {
  followTheme(config.ui().theme);                 // before any window: the splash is painted in it too
  // No application menu, and with it none of Electron's default accelerators — Ctrl+R reloading the
  // page, Ctrl+W closing the window — behind a frameless window that shows no menu. Text fields keep
  // their own Ctrl+C/V/X/A/Z: Chromium handles those itself on Windows and Linux.
  Menu.setApplicationMenu(null);
  openSplash();
  // Alone on the machine for its first frame: the app's renderer is a much heavier start.
  await splashReady(SPLASH_PAINT_CAP_MS);

  splashSays("Reading settings…");
  registerIpc();
  splashSays("Scanning projects…");
  const found = (await projectsFeature.scan()).length;
  splashSays(`Opening ${found} project${found === 1 ? "" : "s"}…`);
  await createWindow();
  splashSays("Starting the monitor…");
  metricsFeature.start();
  usageFeature.start();                           // the usage figures start keeping themselves current
  watchRegistry();                                // and a cleared session is noticed whatever the window does
  if (TERMINALS_SUPPORTED && config.ui().minimizeTerminals) {
    setTimeout(() => void terminals.learn(projectsFeature.terminalPids()), TERMINALS_WARMUP_MS).unref();
  }
  clipboardFeature.rearm();

  closeSplash();
  if (window) {
    reveal(window);
    if (!process.env[NO_ACTIVATE_ENV]) window.focus();
  }
  shown = true;
  console.log(`[hangar] window ready — ${found} projects from ${claudeHome()}`);
  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow();
  });
}

// A different Claude home is a different Hangar — its own browser profile and its own instance lock
// below — so the test suite and a developer's build run beside the installed app, not instead of it.
if (process.env[CLAUDE_HOME_ENV]) app.setPath("userData", join(claudeHome(), "cache", "hangar-profile"));

// One Hangar at a time. A second launch — the shortcut again, `claude --p` from another terminal —
// hands over to the running one and leaves: two would fight over the same band and the same
// settings file, and there is nothing a second window could show that the first does not.
if (!app.requestSingleInstanceLock()) {
  // exit, not quit: nothing has been created that the quit events would have to release.
  app.exit(0);
} else {
  app.on("second-instance", () => {
    // Not during start-up: showing the window then puts it beside the splash, and it is about to
    // appear anyway.
    if (!shown || !window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  void app.whenReady().then(start);
}

process.on("uncaughtException", (error) => {
  console.error("[hangar] fatal:", error);
  closeSplash();                                  // never leave a loading window with no app
  window?.show();
});

// An app that disappears should say why. These are the three ways it can happen without anyone
// closing a window, and all three are silent by default.
process.on("unhandledRejection", (reason) => console.error("[hangar] unhandled rejection:", reason));
app.on("render-process-gone", (_event, _contents, details) =>
  console.error("[hangar] renderer gone:", details.reason, details.exitCode));
app.on("child-process-gone", (_event, details) =>
  console.error("[hangar] child gone:", details.type, details.reason, details.exitCode));

/** How long a process may take to be gone after its window closed; the watchdog kills it after that. */
const EXIT_GRACE_MS = 10_000;

/**
 * Whoever is still here ten seconds after its window closed is killed from outside.
 *
 * Main processes were measured alive for hours after their window was gone: a shell call that never
 * answered kept a worker thread, and process teardown waited for it — past the point where any
 * JavaScript runs, so nothing in-process can promise the exit. Since one Hangar holds the
 * single-instance lock, the next launch handed over to the zombie and left; Hangar "would not start".
 * A detached PowerShell holds our process handle (PID reuse cannot mislead it) and kills us if we
 * are still here when its wait ends. Config writes are synchronous and done by then; the renderer
 * keeps nothing in browser storage; Chromium's own caches survive a kill.
 */
let watchdogArmed = false;
function armExitWatchdog(): void {
  if (watchdogArmed) return;
  watchdogArmed = true;
  const script = `$p = Get-Process -Id ${process.pid} -ErrorAction Stop; if (-not $p.WaitForExit(${EXIT_GRACE_MS})) { $p.Kill() }`;
  try {
    spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
  } catch (error) {
    console.error("[hangar] exit watchdog:", (error as Error).message);
  }
}

let leaving: Promise<void> | null = null;

/**
 * The one way out on Windows, whichever door was used: the window's close button, an `app.quit()`
 * (turned into a window close by `before-quit` below), an update installing itself.
 *
 * Own cleanup first — the sampler finishes the sample in flight (MetricsFeature.stop says why) —
 * then `app.exit(0)` rather than the quit rounds:
 * everything of ours is released by then, and Windows reclaims the reservation of a dead process.
 * The watchdog covers whatever teardown may still wait on, a stuck sampler included.
 *
 * No time limit on the sampler here: leaving while it is still inside a native call is exactly what
 * aborts the process (koffi throws into the terminating isolate, exit 134: a crash dump from an e2e
 * run on a busy desk, while this wait was capped at five seconds). A sampler that never ends is the
 * watchdog's, which kills the process from outside, where no teardown runs and nothing can abort.
 */
function leave(): Promise<void> {
  if (leaving) return leaving;
  armExitWatchdog();
  const asked = Date.now();
  leaving = metricsFeature.shutdown().then(() => {
    console.log(`[hangar] leaving, ${Date.now() - asked} ms after the window closed`);
    clipboardFeature.dispose();
    app.exit(0);
  });
  return leaving;
}

app.on("window-all-closed", () => {
  console.log("[hangar] window-all-closed -> quitting");
  usageFeature.stop();
  if (registryTimer) clearInterval(registryTimer);
  if (process.platform === "win32") {
    void leave();                               // under way already when the window's `close` ran
    return;
  }
  void metricsFeature.shutdown();
  dockFeature.releaseSync();
  app.quit();                                   // X11 struts need the quit events (`before-quit`)
});

app.on("will-quit", () => {
  clipboardFeature.dispose();
  stopFocusHelper();                              // its input ends, and it exits with the app
});

// Windows: every `app.quit()` becomes a window close, so there is one way out (`leave`) and the
// sampler is never terminated mid-call. Elsewhere the dock decides whether the quit has to wait
// (X11 struts need an `xprop` call); the shell only holds the door, and exactly once.
app.on("before-quit", (event) => {
  closeAnswered = true;                         // quitting on its own: nobody is asked
  if (process.platform === "win32") {
    event.preventDefault();
    if (window && !window.isDestroyed()) window.close();
    else void leave();
    return;
  }
  const pending = dockFeature.releaseOnQuit();
  if (!pending) return;
  event.preventDefault();
  void pending.finally(() => app.quit());
});
