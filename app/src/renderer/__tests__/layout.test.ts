import { describe, expect, it } from "vitest";

import { BAND_MAX_HEIGHT, COLUMN_MAX_WIDTH, COMPACT_MAX_WIDTH, layoutFor, STACK_MIN, stackedTopHeight } from "../useLayoutMode";
import { CARD_INSET, fitsUpright, isNarrow, NARROW_CARD, textWidth, WIDE_CARD } from "../components/Chart";
import { type BandSize, dragBands, FILES_COLUMN_BACK, gaugesAcross, FILES_COLUMN_MIN, fitSidePanes, hasFileColumn, LIST_MIN } from "../useLayoutMode";

describe("layoutFor", () => {
  it("treats a wide, short dock as a band", () => {
    expect(layoutFor(2560, 278)).toBe("band");            // the band this machine actually docks to
    expect(layoutFor(1200, BAND_MAX_HEIGHT)).toBe("band");
  });

  it("treats a narrow, tall dock as a column", () => {
    expect(layoutFor(380, 1400)).toBe("column");          // a left/right dock on a portrait panel
    expect(layoutFor(COLUMN_MAX_WIDTH, 900)).toBe("column");
  });

  it("prefers the column when the window is both narrow and short", () => {
    expect(layoutFor(400, 300)).toBe("column");
  });

  it("drops the detail panel before the window gets tight", () => {
    expect(layoutFor(COMPACT_MAX_WIDTH, 900)).toBe("compact");
  });

  it("uses everything when there is room", () => {
    expect(layoutFor(1400, 800)).toBe("full");
  });
});

describe("layout modes", () => {
  it("stacks below the width the user chose, and only in auto", () => {
    expect(layoutFor(800, 900, "auto", 900)).toBe("column");
    expect(layoutFor(1000, 900, "auto", 900)).not.toBe("column");
    // Fixed choices ignore the size entirely.
    expect(layoutFor(1600, 1000, "vertical", 400)).toBe("column");
    expect(layoutFor(300, 900, "horizontal", 900)).not.toBe("column");
  });

  it("keeps the short-window band when the layout is not stacked", () => {
    expect(layoutFor(1600, 300, "auto", 520)).toBe("band");
    expect(layoutFor(1600, 300, "horizontal", 520)).toBe("band");
  });
});

/**
 * The stacked layout's upper pane, cut to what the window can spare.
 *
 * Reported from a docked band: the project list was remembered at 661 px and the band was 762 px
 * tall, so entering a project showed no sessions at all — they were below the bottom of the window.
 */
describe("stackedTopHeight", () => {
  // The reported case: a 762 px band, whose header and toolbar leave the panes 613 px between them.
  const BAND_PANES = 613;

  it("leaves room for the pane below it", () => {
    const top = stackedTopHeight(661, BAND_PANES);
    expect(top).toBeLessThan(661);
    expect(BAND_PANES - top).toBeGreaterThanOrEqual(STACK_MIN);
  });

  it("honours the remembered height when there is room for it", () => {
    expect(stackedTopHeight(661, 1250)).toBe(661);
  });

  it("keeps the upper pane a list rather than a sliver", () => {
    expect(stackedTopHeight(661, 150)).toBe(STACK_MIN);
  });

  it("leaves the even split alone, and waits until it has been measured", () => {
    expect(stackedTopHeight(0, BAND_PANES)).toBe(0);
    expect(stackedTopHeight(661, 0)).toBe(0);          // nothing measured yet: split evenly
  });
});

/**
 * A card's shape must not chase its own width.
 *
 * Standing a card upright frees width, which put it back over the threshold, which laid it down
 * again: at the boundary the two shapes alternated forever. One threshold cannot do this job.
 */
describe("isNarrow", () => {
  it("keeps the shape it is in through the gap between the thresholds", () => {
    const between = (NARROW_CARD + WIDE_CARD) / 2;
    expect(isNarrow(between, true), "upright stays upright").toBe(true);
    expect(isNarrow(between, false), "and across stays across").toBe(false);
  });

  it("still changes shape when the width really leaves the gap", () => {
    expect(isNarrow(NARROW_CARD - 20, false)).toBe(true);
    expect(isNarrow(WIDE_CARD + 20, true)).toBe(false);
  });

  it("never oscillates: one width, applied over and over, settles", () => {
    for (const width of [100, NARROW_CARD, 150, WIDE_CARD, 200]) {
      let shape = isNarrow(width, false);
      const settled = shape;
      for (let i = 0; i < 10; i += 1) shape = isNarrow(width, shape);
      expect(shape, `width ${width} settles`).toBe(settled);
    }
  });

  it("does not guess before the card has been measured", () => {
    expect(isNarrow(0, true)).toBe(true);
    expect(isNarrow(0, false)).toBe(false);
  });
});

/**
 * Whether a second reading fits an upright card is measured, not thresholded: "2h 15m" fits a card
 * that "1d 12h 30m" does not. Without a canvas to measure on there is nothing to compare, and the
 * reading stays — dropping it on a guess is the fault this replaces.
 */
describe("fitsUpright", () => {
  it("gives an unmeasured card, or an unmeasurable page, the benefit of the doubt", () => {
    expect(fitsUpright("↻ 1d 12h 30m", 0)).toBe(true);
    expect(textWidth("↻ 1d 12h 30m")).toBe(0);
    expect(fitsUpright("↻ 1d 12h 30m", 40)).toBe(true);
  });

  it("measures against the card's usable width, which is less than the card", () => {
    expect(CARD_INSET).toBeGreaterThan(0);
    expect(CARD_INSET).toBeLessThan(NARROW_CARD);
  });
});

/**
 * The file column appears by width, not by which layout the settings chose: "stacked" is a choice
 * about the lists, and a stacked window 1400 px wide has a column's worth of room going spare.
 */
describe("hasFileColumn", () => {
  it("keeps what it has through the gap between the two thresholds", () => {
    const between = (FILES_COLUMN_MIN + FILES_COLUMN_BACK) / 2;
    expect(hasFileColumn(between, true)).toBe(true);
    expect(hasFileColumn(between, false)).toBe(false);
  });

  it("appears in a wide window and goes when the window really is narrow", () => {
    expect(hasFileColumn(FILES_COLUMN_BACK, false)).toBe(true);
    expect(hasFileColumn(FILES_COLUMN_MIN - 1, true)).toBe(false);
    expect(hasFileColumn(480, false)).toBe(false);
  });

  it("never oscillates, and does not guess before the window has been measured", () => {
    for (const width of [400, FILES_COLUMN_MIN, 950, FILES_COLUMN_BACK, 1600]) {
      let shape = hasFileColumn(width, false);
      const settled = shape;
      for (let i = 0; i < 10; i += 1) shape = hasFileColumn(width, shape);
      expect(shape, `width ${width} settles`).toBe(settled);
    }
    expect(hasFileColumn(0, true)).toBe(true);
    expect(hasFileColumn(0, false)).toBe(false);
  });
});

describe("fitSidePanes", () => {
  const floor = { nav: 180, aside: 160 };

  it("leaves the panes alone when the lists between them have their room", () => {
    expect(fitSidePanes(1180, { nav: 288, aside: 320 }, floor, 10)).toEqual({ nav: 288, aside: 320 });
  });

  it("gives way so the lists keep their floor, each pane in proportion to what it can spare", () => {
    // 640 px with 288 + 208 left the lists 134 px.
    const fit = fitSidePanes(640, { nav: 288, aside: 208 }, floor, 10);
    expect(640 - 10 - fit.nav - fit.aside).toBeGreaterThanOrEqual(LIST_MIN - 1);
    expect(fit.nav).toBeGreaterThan(floor.nav);
    expect(fit.aside).toBeGreaterThan(floor.aside);
  });

  it("never takes a pane under its own floor", () => {
    expect(fitSidePanes(560, { nav: 288, aside: 208 }, floor, 10)).toEqual(floor);
  });
});

describe("dragBands", () => {
  // Detail, side pane, gauges, all open: 200 + 300 + 100 px, headings 20 px.
  const bands = (): BandSize[] => [
    { height: 200, head: 20, min: 44, open: true },
    { height: 300, head: 26, min: 80, open: true },
    { height: 100, head: 20, min: 70, open: true },
  ];

  it("moves height between the two sections either side of the line, and no others", () => {
    const after = dragBands(bands(), 0, 1, 50);
    expect(after.map((band) => band.height)).toEqual([250, 250, 100]);
    expect(after.every((band) => band.open)).toBe(true);
  });

  it("folds the section above when it is dragged under one row, and gives the room to the one below", () => {
    const after = dragBands(bands(), 0, 1, -170);
    expect(after[0]).toMatchObject({ height: 20, open: false });
    expect(after[1]).toMatchObject({ height: 480, open: true });
  });

  it("folds the section below when it is dragged under one row", () => {
    const after = dragBands(bands(), 1, 2, 40);
    expect(after[2]).toMatchObject({ height: 20, open: false });
    expect(after[1]).toMatchObject({ height: 380, open: true });
  });

  it("opens the section again when the same drag comes back", () => {
    expect(dragBands(bands(), 1, 2, -10).every((band) => band.open)).toBe(true);
  });
});

describe("gaugesAcross", () => {
  it("lays the gauges across when the section is shorter than they are stacked", () => {
    expect(gaugesAcross(300, 430, false)).toBe(true);
    expect(gaugesAcross(430, 430, false)).toBe(false);
  });

  it("stacks them again once the section is as tall as the stack it remembers", () => {
    expect(gaugesAcross(429, 430, true)).toBe(false);
    expect(gaugesAcross(440, 430, true)).toBe(false);
    expect(gaugesAcross(200, 430, true)).toBe(true);
  });

  it("does not change on a size not measured yet", () => {
    expect(gaugesAcross(0, 430, true)).toBe(true);
    expect(gaugesAcross(300, 0, false)).toBe(false);
  });
});
