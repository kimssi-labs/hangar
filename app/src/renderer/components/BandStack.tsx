/**
 * Sections one above the other that share a column's height — the side column's details, side
 * pane and gauges.
 *
 * Each folds to its heading. The line between two open sections drags height from one to the
 * other; dragged under a row of its own, a section folds and its neighbour takes the room. Until
 * the first drag or fold each is drawn the way the column always was (`auto`); after it, open
 * sections share the height by the weights left, so the split means the same at any window height.
 * A double-click on a line gives the default back. A shrinking window folds nothing: a section
 * only keeps its `min`.
 */
import { useRef, useState, type CSSProperties, type ReactNode } from "react";

import type { AsideBands } from "@core/types";

import { type BandSize, dragBands } from "../useLayoutMode";
import { useText } from "../useText";

export interface Fold {
  open: boolean;
  toggle(): void;
  /** Its height is the column's to give (dragged or folded once), not what its content asks for. */
  fixed: boolean;
}

export interface Band {
  key: string;
  /** Heading and one row: the least the section is open at. */
  min: number;
  /** How it is drawn before anything was dragged or folded. */
  auto: CSSProperties;
  testId?: string;
  /** The section; its first element is its heading, which is all that shows while it is folded. */
  render(fold: Fold): ReactNode;
}

const EMPTY: AsideBands = { sizes: {}, closed: [] };

export function BandStack({ bands, saved, onSave }: {
  bands: Band[];
  saved: AsideBands | undefined;
  onSave(state: AsideBands): void;
}) {
  const t = useText();
  // Taken from the settings until the first change here, and from then on this is the truth.
  const [state, setState] = useState<AsideBands | null>(null);
  const now = state ?? saved ?? EMPTY;
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const drag = useRef<{ start: BandSize[]; above: number; below: number; y: number; base: Record<string, number>; next: AsideBands } | null>(null);
  const isOpen = (key: string): boolean => !now.closed.includes(key);
  const sized = Object.keys(now.sizes).length > 0;

  const measure = (): BandSize[] => bands.map((band, index) => {
    const box = boxes.current[index];
    return {
      height: box?.getBoundingClientRect().height ?? 0,
      head: box?.firstElementChild?.getBoundingClientRect().height ?? 0,
      min: band.min,
      open: isOpen(band.key),
    };
  });
  /** The weights these heights make: the open sections' own, the folded ones' as remembered. */
  const weigh = (sizes: BandSize[], remembered: Record<string, number>): AsideBands => {
    const total = sizes.reduce((sum, band) => sum + band.height, 0) || 1;
    const next: Record<string, number> = { ...remembered };
    bands.forEach((band, index) => { if (sizes[index]?.open) next[band.key] = (sizes[index] as BandSize).height / total; });
    // A section not drawn now (the side pane switched off) keeps its fold for when it is back.
    const gone = now.closed.filter((key) => !bands.some((band) => band.key === key));
    return { sizes: next, closed: [...gone, ...bands.filter((_, index) => !sizes[index]?.open).map((band) => band.key)] };
  };
  const commit = (next: AsideBands): void => { setState(next); onSave(next); };
  /**
   * Folding keeps the section's share to open at again, and opening hands it back: the shares are
   * left alone, so a fold and an unfold put every section where it was. Only the first one, while the
   * column is still drawn by default, takes the shares from what is on screen.
   */
  const toggle = (key: string): void => {
    const next = sized ? now : weigh(measure(), now.sizes);
    commit({ ...next, closed: next.closed.includes(key) ? next.closed.filter((k) => k !== key) : [...next.closed, key] });
  };
  const nearestOpen = (from: number, step: number): number => {
    for (let index = from; index >= 0 && index < bands.length; index += step) if (isOpen((bands[index] as Band).key)) return index;
    return -1;
  };

  const weight = (key: string): number => now.sizes[key] ?? 0.1;
  // Shares of what the open ones have between them: flex-grow adding up to less than 1 leaves the
  // rest of the column empty (one section open at 0.53 filled half of it).
  const openWeight = bands.reduce((sum, band) => sum + (isOpen(band.key) ? weight(band.key) : 0), 0) || 1;
  const style = (band: Band): CSSProperties => {
    if (!isOpen(band.key)) return { flex: "0 0 auto" };
    if (!sized) return band.auto;
    return { flex: `${weight(band.key) / openWeight} 1 0px`, minHeight: band.min };
  };
  // Nothing open grows (all folded, or the one that grows by default is): the headings stay at the top.
  const grows = bands.some((band) => isOpen(band.key) && (sized || String(band.auto.flex ?? "").startsWith("1")));

  return (
    <>
      {bands.map((band, index) => {
        const above = nearestOpen(index - 1, -1);
        const below = nearestOpen(index, 1);
        const live = index > 0 && above >= 0 && below >= 0;
        return (
          <div key={band.key} className="contents">
            {index > 0 ? (
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label={t("tip.resizeSection")}
                className={`shrink-0 h-1 border-t border-ink-600 transition-colors ${live
                  ? "cursor-row-resize hover:bg-accent/40 active:bg-accent/60" : ""}`}
                onPointerDown={live ? (event) => {
                  const start = measure();
                  const next = weigh(start, now.sizes);
                  drag.current = { start, above, below, y: event.clientY, base: next.sizes, next };
                  event.currentTarget.setPointerCapture(event.pointerId);
                } : undefined}
                onPointerMove={(event) => {
                  const at = drag.current;
                  if (!at || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  // A section folded by this drag remembers the height it had when the drag began.
                  at.next = weigh(dragBands(at.start, at.above, at.below, event.clientY - at.y), at.base);
                  setState(at.next);
                }}
                onPointerUp={(event) => {
                  event.currentTarget.releasePointerCapture(event.pointerId);
                  const at = drag.current;
                  drag.current = null;
                  if (!at) return;
                  // Where the button came up, not where the last move was seen: a busy page drops
                  // moves, and the drag stopped short of the pointer.
                  at.next = weigh(dragBands(at.start, at.above, at.below, event.clientY - at.y), at.base);
                  setState(at.next);
                  onSave(at.next);
                }}
                onDoubleClick={() => commit(EMPTY)}
              />
            ) : null}
            <div
              ref={(element) => { boxes.current[index] = element; }}
              data-testid={band.testId}
              className="min-h-0 overflow-hidden flex flex-col"
              style={style(band)}
            >
              {band.render({ open: isOpen(band.key), toggle: () => toggle(band.key), fixed: sized && isOpen(band.key) })}
            </div>
          </div>
        );
      })}
      {grows ? null : <div className="flex-1" />}
    </>
  );
}

/** A section's heading: its name, and a click to fold or open it. */
export function BandHead({ label, fold }: { label: string; fold: Fold }) {
  return (
    <button type="button" aria-expanded={fold.open} onClick={fold.toggle}
      className="shrink-0 w-full text-left px-2 py-1 text-[11px] font-semibold text-bone-300 hover:text-bone-100 truncate">
      {fold.open ? "▾" : "▸"} {label}
    </button>
  );
}
