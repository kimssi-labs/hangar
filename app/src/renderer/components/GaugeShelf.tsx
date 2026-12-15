/**
 * The full layout's gauges, in the room their section of the side column gives them: one under
 * another while that room holds them all, and across in one row, the way the stacked layout's strip
 * draws them, once the section is dragged shorter than that. A card too narrow to read across then
 * stands its bar up (UsageCard, AreaChart), and the bars take the row's height. Dragged taller
 * again, the gauges stack again.
 *
 * Only a section whose height was set by hand (`fixed`) lays them across: drawn by default the
 * section is as tall as what is in it, and a row would make it shorter and keep it so. The parent
 * gives this a new key when the set of gauges changes, so the stack is measured again.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { gaugesAcross } from "../useLayoutMode";

export function GaugeShelf({ fixed, stacked, across, footer }: {
  fixed: boolean;
  /** The cards one under another. */
  stacked: ReactNode;
  /** The same cards for one row. */
  across: ReactNode;
  /** The line under the gauges. */
  footer: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [isAcross, setAcross] = useState(false);
  // What is drawn and how tall the stack was, for the observer's callback: the stack can only be
  // measured while it is the one drawn.
  const drawn = useRef(false);
  const stack = useRef(0);
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    const update = (): void => {
      if (!drawn.current) stack.current = element.scrollHeight;
      drawn.current = fixed && gaugesAcross(element.clientHeight, stack.current, drawn.current);
      setAcross(drawn.current);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fixed]);

  return (
    <div
      ref={body}
      data-testid="gauge-shelf"
      data-across={isAcross}
      className={isAcross
        ? "flex-1 min-h-0 overflow-hidden px-2 pb-2 pt-1 flex flex-col gap-1"
        : "flex-1 min-h-0 overflow-auto px-3 pb-3 pt-1 space-y-2"}
    >
      {isAcross ? (
        <>
          <div className="flex-1 min-h-0 flex gap-1 [&>*]:min-w-0 [&>*]:flex-1">{across}</div>
          <div className="shrink-0 text-center">{footer}</div>
        </>
      ) : (
        <>
          {stacked}
          {footer}
        </>
      )}
    </div>
  );
}
