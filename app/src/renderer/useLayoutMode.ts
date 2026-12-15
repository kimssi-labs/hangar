/**
 * How much room the window has, as one word.
 *
 * Docked as a band the window is either short and wide (top/bottom edge) or tall and narrow
 * (left/right edge), and both have to work without a scrollbar — so the mode is decided per axis
 * rather than by one breakpoint.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import type { LayoutMode } from "@core/types";

export type LayoutShape = "full" | "compact" | "band" | "column";

/** Below this height the window is a horizontal band: one strip, nothing stacked. */
export const BAND_MAX_HEIGHT = 420;
/** Below this width it is a vertical column: the lists stack instead of sitting side by side. */
export const COLUMN_MAX_WIDTH = 520;
/** Below this width the detail panel has to go — it would squeeze the list to nothing. */
export const COMPACT_MAX_WIDTH = 960;

/** Smallest a stacked pane may be and still be a list rather than a sliver. */
export const STACK_MIN = 120;
/** The divider between the two stacked panes (`h-1`). */
const STACK_DIVIDER = 4;

/**
 * How tall the upper stacked pane should actually be, given the room the two panes share.
 *
 * The remembered height is in pixels, and a band is often far shorter than the window it was set
 * in: 661 px of project list in a 762 px band left the sessions with nothing, so entering a project
 * showed no sessions at all. The saved value is kept — it fits again in a taller window — but what
 * is drawn never takes so much that the pane below it disappears.
 *
 * `available` is the height of the pair, measured, not the window's: header and toolbar came to
 * 149 px here, and a guessed constant was the difference between a list and a sliver.
 */
export function stackedTopHeight(saved: number, available: number): number {
  if (!saved || !available) return 0;                     // 0 means "share the space evenly"
  // The divider sits between the two panes and is part of what was measured, so it comes off too.
  const most = Math.max(STACK_MIN, available - STACK_MIN - STACK_DIVIDER);
  return Math.min(saved, most);
}

/**
 * Narrowest window that still has room for the file column beside the lists, and the width at
 * which it comes back.
 *
 * Two numbers for the same reason the gauge cards have two (components/Chart.tsx): taking the
 * column away gives its width back to the lists, which at one threshold would put the window over
 * the line again and bring it straight back. The gap is wider than the column's own minimum.
 */
export const FILES_COLUMN_MIN = 900;
export const FILES_COLUMN_BACK = 1000;

/** Whether the file column fits, given whether it is there now — sticky at the boundary. */
export function hasFileColumn(width: number, had: boolean): boolean {
  if (width <= 0) return had;                             // not measured yet: do not flip on a guess
  return had ? width >= FILES_COLUMN_MIN : width >= FILES_COLUMN_BACK;
}

/** The lists between the side panes keep at least this much: at 640 px they were left 130. */
export const LIST_MIN = 280;

/**
 * The side panes' widths, given way so the lists between them keep LIST_MIN.
 *
 * A pane's width is its own choice (dragged, or the shape's default) and the window does not know
 * it: a 288 px project list and a 208 px gauge column in a 560 px window left the sessions 60 px,
 * the search box with no width and New drawn over it. Each pane gives up its share of what is
 * missing, in proportion to how far it is above its own floor, and never goes under that floor.
 */
export function fitSidePanes(
  window: number,
  wanted: { nav: number; aside: number },
  floor: { nav: number; aside: number },
  gutters: number,
): { nav: number; aside: number } {
  const over = wanted.nav + wanted.aside - (window - gutters - LIST_MIN);
  const giveNav = Math.max(0, wanted.nav - floor.nav);
  const giveAside = Math.max(0, wanted.aside - floor.aside);
  if (window <= 0 || over <= 0 || giveNav + giveAside <= 0) return wanted;
  const share = Math.min(1, over / (giveNav + giveAside));
  return { nav: Math.round(wanted.nav - giveNav * share), aside: Math.round(wanted.aside - giveAside * share) };
}

/** A section of the side column as a drag finds it: its height, its heading's, the least it is open at. */
export interface BandSize {
  height: number;
  head: number;
  /** Heading and one row: anything shorter shows nothing to read. */
  min: number;
  open: boolean;
}

/**
 * The sections after the line between `above` and `below` (both open) has moved `delta` pixels
 * from where the drag began. Only those two change, and together they keep their height. One
 * squeezed under a row folds to its heading and the other takes the room; the drag coming back
 * opens it again, since every move is worked out from the start.
 */
export function dragBands(start: BandSize[], above: number, below: number, delta: number): BandSize[] {
  const upper = start[above] as BandSize;
  const lower = start[below] as BandSize;
  const pair = upper.height + lower.height;
  let height = Math.min(Math.max(upper.height + delta, upper.head), pair - lower.head);
  let open = [true, true];
  if (height < upper.min) { height = upper.head; open = [false, true]; }
  else if (pair - height < lower.min) { height = pair - lower.head; open = [true, false]; }
  return start.map((band, index) => index === above ? { ...band, height, open: open[0] as boolean }
    : index === below ? { ...band, height: pair - height, open: open[1] as boolean } : band);
}

/**
 * Whether the side column's gauges lie across in one row, as the stacked layout's strip does,
 * rather than one under another: when the section has less room than the stack takes. `stacked` is
 * the stack's height as last measured while it was drawn. Lying across changes the section's
 * content, never its height, so one line is enough; a pixel is left to rounding.
 */
export function gaugesAcross(room: number, stacked: number, wasAcross: boolean): boolean {
  if (room <= 0 || stacked <= 0) return wasAcross;      // not measured yet: do not flip on a guess
  return room + 1 < stacked;
}

export function layoutFor(
  width: number,
  height: number,
  mode: LayoutMode = "auto",
  stackBelow: number = COLUMN_MAX_WIDTH,
): LayoutShape {
  if (mode === "vertical") return "column";       // stacked, whatever the window is doing
  if (mode !== "horizontal" && width <= stackBelow) return "column";
  // Narrow wins over short: a 400x300 window is a column with a tiny list, not a strip of columns.
  if (height <= BAND_MAX_HEIGHT) return "band";
  if (width <= COMPACT_MAX_WIDTH) return "compact";
  return "full";
}

/**
 * An element's border-box size along one axis, and the callback ref that keeps it measured.
 *
 * Measured whenever the element is drawn, not when the window changes shape: docking from the
 * settings screen draws the stack while the window keeps its size, and it read 0 until a resize.
 */
export function useMeasured(axis: "width" | "height"): [number, (element: HTMLElement | null) => void] {
  const [size, setSize] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!element) { setSize(0); return; }
    const measure = (): void => setSize(element.getBoundingClientRect()[axis]);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(element);
  }, [axis]);
  return [size, ref];
}

export function useLayoutMode(
  mode: LayoutMode = "auto",
  stackBelow: number = COLUMN_MAX_WIDTH,
): { mode: LayoutShape; width: number; height: number } {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const onResize = (): void => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return { mode: layoutFor(size.width, size.height, mode, stackBelow), ...size };
}
