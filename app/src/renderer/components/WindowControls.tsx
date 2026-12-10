/**
 * The caption buttons, drawn by us.
 *
 * Minimise, maximise and close are the window's own. Anything else a feature wants beside them —
 * the dock button, today — arrives through `slot`: this component does not know what a band is,
 * and a feature that changes what its button means changes its own file, not this one.
 */
import type { ReactNode } from "react";

import { useText } from "../useText";

export interface WindowControlsProps {
  /** The window is maximised: the middle button offers its old size back. */
  maximized: boolean;
  onMinimize: () => void;
  /** Maximise, or restore when already maximised. */
  onMaximize: () => void;
  onClose: () => void;
  /** Kept above every other window: the pin is pressed in. */
  onTop: boolean;
  onPin: () => void;
  /** The session terminals go down and come back with the window; null hides the button, and so does a
   *  title bar under 360 px (index.css), where six caption buttons would push close out of the window. */
  withTerminals: boolean | null;
  onTerminals: () => void;
  /** A feature's own button, drawn before the window's three. */
  slot?: ReactNode;
}

/** A caption button's shape; `caption-button` lets a narrow title bar narrow them (index.css). */
const CAPTION_SHAPE = "caption-button no-drag grid h-8 w-11 place-items-center transition-colors";
/** A caption button. */
export const CAPTION_BUTTON = `${CAPTION_SHAPE} text-bone-400`;
const BUTTON = CAPTION_BUTTON;

/**
 * A caption button that stays pressed while its setting is on: the accent colour on a tinted ground,
 * so on and off read apart at a glance, hovered or not.
 *
 * One text colour at a time. With two on one element the stylesheet's order decides, not the class
 * list's, and `text-bone-400` comes after `text-accent` there: the accent never showed, and the only
 * difference left was a faint fill (reported). The fill is inset (`bg-clip-content p-1`): it stops short
 * of the window's top rows, which a band keeps in the page's colour (window.spec, every edge).
 */
export function captionToggle(on: boolean): string {
  return `${CAPTION_SHAPE} ${on ? "text-accent bg-accent/15 hover:bg-accent/25 rounded-lg bg-clip-content p-1" : "text-bone-400 hover:bg-ink-700 hover:text-bone-100"}`;
}

export function WindowControls({ maximized, onMinimize, onMaximize, onClose, onTop, onPin, withTerminals, onTerminals, slot }: WindowControlsProps) {
  const t = useText();
  return (
    <div className="flex shrink-0 self-start">
      <button
        type="button"
        aria-label={onTop ? t("tip.unpin") : t("tip.pin")}
        aria-pressed={onTop}
        title={onTop ? t("tip.unpin") : t("tip.pin")}
        onClick={onPin}
        className={captionToggle(onTop)}
      >
        {/* A push pin: upright and filled while the window is kept on top, tilted and hollow when not. */}
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill={onTop ? "currentColor" : "none"}
          stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
          <g transform={onTop ? undefined : "rotate(45 6 6)"}>
            <path d="M4 1h4l-.6 3.4L9.5 6.5h-7l2.1-2.1z" />
            <path d="M6 6.5V11" fill="none" />
          </g>
        </svg>
      </button>
      {withTerminals === null ? null : (
        <button
          type="button"
          aria-label={withTerminals ? t("tip.terminalsAlone") : t("tip.terminalsWith")}
          aria-pressed={withTerminals}
          title={withTerminals ? t("tip.terminalsAlone") : t("tip.terminalsWith")}
          onClick={onTerminals}
          className={`${captionToggle(withTerminals)} terminals-button`}
        >
          {/* A terminal: a frame with a prompt in it, filled while the terminals go down with the window. */}
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none"
            stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
            <rect x="0.75" y="1.75" width="10.5" height="8.5" rx="1" fill={withTerminals ? "currentColor" : "none"} fillOpacity="0.35" />
            <path d="M3 4.5l1.75 1.5L3 7.5M6.25 7.75H9" />
          </svg>
        </button>
      )}
      {slot}

      <button type="button" aria-label={t("tip.minimise")} title={t("tip.minimise")} onClick={onMinimize}
        className={`${BUTTON} hover:bg-ink-700 hover:text-bone-100`}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M0 5h10" stroke="currentColor" strokeWidth="1" />
        </svg>
      </button>

      <button
        type="button"
        aria-label={maximized ? t("tip.restore") : t("tip.maximise")}
        title={maximized ? t("tip.restore") : t("tip.maximise")}
        onClick={onMaximize}
        className={`${BUTTON} hover:bg-ink-700 hover:text-bone-100`}
      >
        {maximized ? (
          // Two overlapping frames: the same glyph Windows uses for "restore down".
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1">
            <path d="M2.5 2.5V0.5h7v7h-2" />
            <rect x="0.5" y="2.5" width="7" height="7" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="0.5" y="0.5" width="9" height="9" />
          </svg>
        )}
      </button>

      <button type="button" aria-label={t("tip.close")} title={t("tip.close")} onClick={onClose}
        className={`${BUTTON} hover:bg-bad hover:text-white`}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" stroke="currentColor" strokeWidth="1">
          <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" />
        </svg>
      </button>
    </div>
  );
}
