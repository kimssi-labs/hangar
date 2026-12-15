/**
 * The side pane: the sessions running now, the project's files, the skills it can use, the account's
 * Artifacts — one at a time, under a row of tabs. It sits wherever the file panel used to (a column of its own, under the
 * detail panel, or under the sessions); the features draw the contents, this only switches them.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";

import { NAVIGATION, nextIndex, PAGE_ROWS } from "@core/keymap";
import type { SidePaneTab } from "@core/types";

import { api } from "../api";
import { useText } from "../useText";
import type { Fold } from "./BandStack";

const GLYPH: Record<SidePaneTab, string> = { live: "●", files: "▤", skills: "⚡", artifacts: "◧" };

export function SidePane({ tabs, active, compact, onPick, badges = {}, fold, children }: {
  /** The tabs switched on in Settings, in order. */
  tabs: SidePaneTab[];
  active: SidePaneTab;
  /** A number to show on a tab whichever tab is in front — what is waiting there; 0 shows none. */
  badges?: Partial<Record<SidePaneTab, number>>;
  /** Too narrow for words: the tabs are their glyphs, named on hover. */
  compact: boolean;
  onPick(tab: SidePaneTab): void;
  /** In the side column, where it folds to its tabs: a tab picked while folded opens it again. */
  fold?: Fold;
  children: ReactNode;
}) {
  const t = useText();
  const pick = (tab: SidePaneTab): void => {
    onPick(tab);
    if (fold && !fold.open) fold.toggle();
  };
  return (
    <>
      <div className="shrink-0 flex items-stretch border-b border-ink-600">
        {/* One Tab stop, the tab in front; ← → pick the one beside it, as a click on it would. */}
        <div
          role="tablist"
          className="flex-1 min-w-0 flex items-stretch gap-0.5 px-1"
          onKeyDown={(event) => {
            const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
            if (!step || tabs.length < 2) return;
            event.preventDefault();
            const index = (tabs.indexOf(active) + step + tabs.length) % tabs.length;
            onPick(tabs[index] as SidePaneTab);
            event.currentTarget.querySelectorAll<HTMLElement>("[role='tab']")[index]?.focus();
          }}
        >
          {tabs.map((tab) => {
            const name = t(`pane.${tab}` as "pane.files");
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={tab === active}
                tabIndex={tab === active ? 0 : -1}
                aria-label={name}
                title={name}
                data-testid={`pane-tab-${tab}`}
                onClick={() => pick(tab)}
                className={`px-2 py-1 text-[11px] border-b-2 -mb-px ${tab === active
                  ? "border-accent text-bone-100"
                  : "border-transparent text-bone-400 hover:text-bone-100"}`}
              >
                {compact ? GLYPH[tab] : name}
                {badges[tab] ? (
                  <span data-testid={`pane-badge-${tab}`}
                    className="ml-1 px-1 rounded-full bg-warn text-[10px] leading-[14px] text-black tabular-nums">
                    {badges[tab]}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {fold ? (
          <button type="button" data-testid="pane-fold" aria-expanded={fold.open} onClick={fold.toggle}
            title={t(fold.open ? "band.fold" : "band.unfold")} aria-label={t(fold.open ? "band.fold" : "band.unfold")}
            className="shrink-0 px-2 text-[11px] text-bone-400 hover:text-bone-100">
            {fold.open ? "▾" : "▸"}
          </button>
        ) : null}
      </div>
      {fold && !fold.open ? null : children}
    </>
  );
}

/** What a side-pane list spreads on its scrolling box to be walked with the keys. */
export interface RovingList {
  ref: React.RefObject<HTMLDivElement>;
  tabIndex: number;
  onFocus(event: FocusEvent<HTMLElement>): void;
  onBlur(event: FocusEvent<HTMLElement>): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
}

/**
 * The keyboard for a list in the side pane: one Tab stop, the arrow keys between its rows.
 *
 * Rows are the elements marked `data-row` (and `tabIndex={-1}`), read from the page at each key, so a
 * folder just opened, a group closed or a search typed is already the order the arrows walk — no
 * state is kept to fall behind. Focus arriving on the list goes on to the row last focused, or the
 * first. → and ← open and close a row that has `aria-expanded`, by clicking it, as the mouse does;
 * what Enter does is each row's own (a button's click, or its own key handler).
 */
export function useRovingRows(): { list: RovingList; first(): void } {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLElement | null>(null);
  return useMemo(() => {
    const rows = (): HTMLElement[] => [...(ref.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const go = (row: HTMLElement | undefined): void => {
      if (!row) return;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
    };
    return {
      list: {
        ref,
        tabIndex: 0,
        onFocus: (event) => {
          const box = event.currentTarget;
          const target = event.target as HTMLElement;
          if (target === box) {
            go(last.current && box.contains(last.current) ? last.current : rows()[0]);
            return;
          }
          if (target.hasAttribute("data-row")) last.current = target;
          // While a row has the focus the list is not a stop of its own, or Shift+Tab from the row
          // would land on the list, which hands the focus straight back to the row.
          box.tabIndex = -1;
        },
        onBlur: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.tabIndex = 0;
        },
        onKeyDown: (event) => {
          const row = event.target as HTMLElement;
          if (!row.hasAttribute("data-row") || event.altKey || event.ctrlKey || event.metaKey) return;
          const move = NAVIGATION[event.key];
          if (move) {
            event.preventDefault();
            const all = rows();
            go(all[nextIndex(move, all.indexOf(row), all.length, PAGE_ROWS)]);
            return;
          }
          const open = row.getAttribute("aria-expanded");
          if ((event.key === "ArrowRight" && open === "false") || (event.key === "ArrowLeft" && open === "true")) {
            event.preventDefault();
            row.click();
          }
        },
      },
      /** For the search box above the list: ↓ goes into it. */
      first: () => go(rows()[0]),
    };
  }, []);
}

/** Which of the side pane's groups are open, and the ways to change that. */
export interface PaneOpen {
  isOpen(key: string): boolean;
  toggle(key: string): void;
  /** Open or close all of `keys` at once — the expand-all button. */
  setAll(keys: string[], open: boolean): void;
}

/**
 * The side pane's open groups, remembered across runs (`ui.paneOpen`). Everything starts closed; a
 * group stays open once opened, until it is closed again — in either tab, in any project.
 */
export function usePaneOpen(saved: string[] | undefined): PaneOpen {
  const [open, setOpen] = useState<Set<string> | null>(null);
  // The settings arrive after the first render; take them once, and from then on this is the truth.
  useEffect(() => { if (open === null && saved) setOpen(new Set(saved)); }, [open, saved]);
  const current = useRef<Set<string>>(new Set());
  current.current = open ?? new Set(saved ?? []);
  const commit = useCallback((next: Set<string>) => {
    setOpen(next);
    void api.saveUi({ paneOpen: [...next] });
  }, []);
  return useMemo(() => ({
    isOpen: (key: string) => current.current.has(key),
    toggle: (key: string) => {
      const next = new Set(current.current);
      if (next.has(key)) next.delete(key); else next.add(key);
      commit(next);
    },
    setAll: (keys: string[], wanted: boolean) => {
      const next = new Set(current.current);
      for (const key of keys) if (wanted) next.add(key); else next.delete(key);
      commit(next);
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [open, saved, commit]);
}

/** One button for both: opens every group while any is closed, and closes them all once all are open. */
export function ExpandAll({ keys, open }: { keys: string[]; open: PaneOpen }) {
  const t = useText();
  if (keys.length === 0) return null;
  const allOpen = keys.every((key) => open.isOpen(key));
  const label = t(allOpen ? "pane.collapseAll" : "pane.expandAll");
  return (
    <button type="button" data-testid="pane-expand-all" title={label} aria-label={label}
      onClick={() => open.setAll(keys, !allOpen)}
      className="shrink-0 text-[12px] px-1 rounded text-bone-400 hover:text-bone-100 hover:bg-ink-700/60">
      {allOpen ? "⊟" : "⊞"}
    </button>
  );
}
