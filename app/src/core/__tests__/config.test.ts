import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

import { ConfigStore, percentFloor, withoutCaptionState } from "../config.js";
import { DEFAULT_PASTE_HOTKEY, DOCK_PERCENT } from "../constants.js";

function makeHome(): string {
  const home = join(mkdtempSync(join(tmpdir(), "cp-config-")), ".claude");
  mkdirSync(join(home, "config"), { recursive: true });
  return home;
}

describe("ConfigStore", () => {
  let home: string;
  let config: ConfigStore;

  beforeEach(() => {
    home = makeHome();
    config = new ConfigStore(home);
  });

  it("reads a settings file that was written with a BOM", () => {
    // PowerShell's -Encoding utf8 writes one; without stripping it every setting silently resets.
    config.saveDock({ enabled: true, device: "\\.\DISPLAY2", edge: "top", percent: 20 });
    const file = join(home, "config", "manager.json");
    writeFileSync(file, "﻿" + readFileSync(file, "utf8"), "utf8");
    expect(config.dock()).toMatchObject({ enabled: true, edge: "top", percent: 20 });
  });

  it("keeps every section in one file", () => {
    config.saveDock({ enabled: true, device: "\\\\.\\DISPLAY1", edge: "left", percent: 30 });
    config.saveStatus({ enabled: true });
    config.saveLaunch({ shell: "cmd", permission: "bypass", terminal: "", customShell: "", pasteHotkey: "", autoClipPath: true, fileLinks: true });
    config.saveUi({ project: "C--Users-Terry", cursor: 4, theme: "dark", language: "system", monitor: true,
      files: true, keepIcons: true, skills: true, live: true, alwaysOnTop: false, minimizeTerminals: false, updateSnoozeUntil: 0, artifacts: true, sidePane: "files", paneOpen: [], zoom: 1, filesView: null, artifactScope: "all", layout: "auto", stackBelow: 520, window: null, navWidth: 0, asideWidth: 0, stackTop: 0, stackPane: 0, asideBands: { sizes: {}, closed: [] } });
    const written = JSON.parse(readFileSync(join(home, "config", "manager.json"), "utf8"));
    expect(Object.keys(written).sort()).toEqual(["dock", "launch", "status", "ui"]);
  });

  it("remembers the dock per monitor arrangement, not just per monitor", () => {
    const desk = "0,0 2560x1440 + -1536,706 1536x961";
    const laptop = "0,0 1536x961";
    config.saveDock({ enabled: true, device: "-1536,706 1536x961", edge: "left", percent: 25 }, desk);
    config.saveDock({ enabled: true, device: "0,0 1536x961", edge: "top", percent: 15 }, laptop);

    // Each set of screens brings back the monitor it was docked to, and how.
    expect(config.dock(null, desk)).toMatchObject({ device: "-1536,706 1536x961", edge: "left", percent: 25 });
    expect(config.dock(null, laptop)).toMatchObject({ device: "0,0 1536x961", edge: "top", percent: 15 });
    // An arrangement never seen before falls back to the last thing used.
    expect(config.dock(null, "0,0 1024x768")).toMatchObject({ edge: "top", percent: 15 });
  });

  it("remembers the dock per monitor and keeps the last one used", () => {
    config.saveDock({ enabled: true, device: "\\\\.\\DISPLAY1", edge: "left", percent: 30 });
    config.saveDock({ enabled: false, device: "\\\\.\\DISPLAY2", edge: "top", percent: 15 });
    expect(config.dock("\\\\.\\DISPLAY1")).toMatchObject({ edge: "left", percent: 30, enabled: true });
    expect(config.dock("\\\\.\\DISPLAY2")).toMatchObject({ edge: "top", percent: 15, enabled: false });
    expect(config.dock().device).toBe("\\\\.\\DISPLAY2");
    expect(config.dockDevices().sort()).toEqual(["\\\\.\\DISPLAY1", "\\\\.\\DISPLAY2"]);
    // A monitor never docked on falls back to the last used values rather than to nothing.
    expect(config.dock("\\\\.\\DISPLAY9")).toMatchObject({ edge: "top", percent: 15 });
  });

  it("remembers a measured floor per axis", () => {
    expect(config.dockFloor("left")).toBe(0);
    config.saveDockFloor("left", 580);
    expect(config.dockFloor("left")).toBe(580);
    expect(config.dockFloor("right")).toBe(580);         // same axis
    expect(config.dockFloor("top")).toBe(0);             // the other one is untouched
  });

  it("turns a floor into the smallest usable percentage", () => {
    expect(percentFloor(0, 1920)).toBe(DOCK_PERCENT.min);
    expect(percentFloor(580, 0)).toBe(DOCK_PERCENT.min);
    expect(percentFloor(580, 1920)).toBe(31);
    expect(percentFloor(580, 1000)).toBe(58);
    expect(percentFloor(5000, 1920)).toBe(DOCK_PERCENT.max);
  });

  it("normalises a hand-edited file instead of crashing", () => {
    writeFileSync(join(home, "config", "manager.json"), '{"dock": {"edge": "sideways", "percent": "junk"}}');
    expect(config.dock()).toMatchObject({ enabled: false, edge: "top", percent: DOCK_PERCENT.default });
    writeFileSync(join(home, "config", "manager.json"), "not json at all");
    expect(config.dock().edge).toBe("top");
    expect(config.launch()).toEqual({ shell: "auto", permission: "default", terminal: "", customShell: "", pasteHotkey: DEFAULT_PASTE_HOTKEY, autoClipPath: true, fileLinks: true });
    expect(config.status()).toEqual({ enabled: true });
    expect(config.ui()).toEqual({ project: null, cursor: 0, theme: "system", language: "system", monitor: true, files: true, keepIcons: true, skills: true, live: true, alwaysOnTop: false, minimizeTerminals: false, updateSnoozeUntil: 0, artifacts: true, sidePane: "files", paneOpen: [], zoom: 1, filesView: null, artifactScope: "all", layout: "auto", stackBelow: 520, window: null, navWidth: 0, asideWidth: 0, stackTop: 0, stackPane: 0, asideBands: { sizes: {}, closed: [] } });
  });

  it("keeps the side column's section shares and folds, and drops what is not one", () => {
    config.saveSection("ui", { asideBands: { sizes: { detail: 0.3, pane: -1, gauges: "x", extra: 0.2 }, closed: ["gauges", 3] } });
    expect(config.ui().asideBands).toEqual({ sizes: { detail: 0.3, extra: 0.2 }, closed: ["gauges"] });
    config.saveSection("ui", { asideBands: "junk" });
    expect(config.ui().asideBands).toEqual({ sizes: {}, closed: [] });
  });

  it("reads an older file's list of usage windows as the switch it became", () => {
    config.saveSection("status", { windows: [] });
    expect(config.status()).toEqual({ enabled: false });
    config.saveSection("status", { windows: ["five_hour"] });       // a few ticked: on, all of them now
    expect(config.status()).toEqual({ enabled: true });
    config.saveSection("status", { windows: null });
    expect(config.status()).toEqual({ enabled: true });
    config.saveStatus({ enabled: false });
    expect(config.status()).toEqual({ enabled: false });
  });

  it("keeps the files panel's chosen view, and follows the room again for one it does not know", () => {
    config.saveSection("ui", { filesView: "tree" });
    expect(config.ui().filesView).toBe("tree");
    config.saveSection("ui", { filesView: "changed" });
    expect(config.ui().filesView).toBe("changed");
    config.saveSection("ui", { filesView: "grid" });
    expect(config.ui().filesView).toBeNull();
  });

  it("keeps a zoom step it knows, and draws at 1 for any other", () => {
    config.saveSection("ui", { zoom: 1.25 });
    expect(config.ui().zoom).toBe(1.25);
    config.saveSection("ui", { zoom: 3 });
    expect(config.ui().zoom).toBe(1);
  });

  it("takes the session terminals down with the window only once that was switched on", () => {
    expect(config.ui().minimizeTerminals).toBe(false);
    config.saveSection("ui", { minimizeTerminals: true });
    expect(config.ui().minimizeTerminals).toBe(true);
    config.saveSection("ui", { minimizeTerminals: "yes" });
    expect(config.ui().minimizeTerminals).toBe(false);
  });

  it("a settings save keeps what the caption buttons set since the screen was opened", () => {
    config.saveSection("ui", { alwaysOnTop: true, minimizeTerminals: true });
    // The settings screen's copy, read before either button was pressed.
    const stale = { ...config.ui(), alwaysOnTop: false, minimizeTerminals: false, zoom: 1.25 };
    config.saveUi({ ...config.ui(), ...withoutCaptionState(stale) });
    expect(config.ui()).toMatchObject({ alwaysOnTop: true, minimizeTerminals: true, zoom: 1.25 });
  });

  it("rejects a launch setting it does not recognise", () => {
    config.saveSection("launch", { shell: "nonsense", permission: "nope" });
    expect(config.launch()).toMatchObject({ shell: "auto", permission: "default" });
  });

  it("keeps a git strategy and mode it knows, and rejects one it does not", () => {
    config.saveSection("git", { strategy: "ff-only", auto: { mode: "safe" } });
    expect(config.git()).toMatchObject({ strategy: "ff-only", auto: { mode: "safe" } });
    config.saveSection("git", { strategy: "squash", auto: { mode: "always" } });
    expect(config.git()).toMatchObject({ strategy: "rebase", auto: { mode: "off" } });
  });

  it("stores project aliases next to the settings", () => {
    config.saveAliases({ "C:/src/demo": "Demo" });
    expect(config.aliases()).toEqual({ "C:/src/demo": "Demo" });
  });
});

describe("reading the settings file", () => {
  it("is not re-read while its size and mtime stand", () => {
    const home = makeHome();
    const file = join(home, "config", "manager.json");
    const old = new Date(Date.now() - 3_600_000);
    writeFileSync(file, JSON.stringify({ launch: { terminal: "aaaa" } }));
    utimesSync(file, old, old);
    const config = new ConfigStore(home);
    expect(config.launch().terminal).toBe("aaaa");
    // Same length, same mtime: only a cached read still says aaaa.
    writeFileSync(file, JSON.stringify({ launch: { terminal: "bbbb" } }));
    utimesSync(file, old, old);
    expect(config.launch().terminal).toBe("aaaa");
  });

  it("sees a write through another store at once, and hands out copies its callers may edit", () => {
    const home = makeHome();
    const file = join(home, "config", "manager.json");
    const old = new Date(Date.now() - 3_600_000);
    const writer = new ConfigStore(home);
    const reader = new ConfigStore(home);
    writer.saveSection("pins", { projects: ["a"], sessions: [] });
    utimesSync(file, old, old);
    expect(reader.pins().projects).toEqual(["a"]);
    (reader.section("pins")["projects"] as string[]).push("edited");
    expect(reader.pins().projects).toEqual(["a"]);
    writer.togglePin("projects", "b");
    expect(reader.pins().projects).toEqual(["a", "b"]);
  });
});
