import { describe, expect, it } from "vitest";
import { parsePaste } from "..";
import { fixture, fixtureNames, SUBMITTED_AT } from "./fixtures";
import { asCivil } from "../dates";

const parse = (name: string) =>
  parsePaste(fixture(name), { submittedAt: SUBMITTED_AT });

describe("MapTap", () => {
  it("parses the Slack shortcode form", () => {
    const r = parse("maptap-slack-shortcodes.txt");
    expect(r.status).toBe("ok");
    expect(r.entries).toHaveLength(1);
    const e = r.entries[0];
    expect(e.game).toBe("maptap");
    expect(e.score).toBe(872);
    expect(e.puzzleDate).toBe("2026-09-18");
    expect(e.puzzleDateSource).toBe("inferred-year");
    expect(e.detail).toMatchObject({ kind: "maptap", rounds: [99, 80, 93, 80, 89] });
  });

  it("parses raw Unicode emoji identically", () => {
    const a = parse("maptap-slack-shortcodes.txt").entries[0];
    const b = parse("maptap-unicode-emoji.txt").entries[0];
    expect(b.score).toBe(a.score);
    expect(b.detail).toEqual(a.detail);
  });

  it("handles Slack's <url|label> syntax", () => {
    const r = parse("maptap-slack-linkified.txt");
    expect(r.entries[0].score).toBe(872);
  });

  it("ignores commentary above the block", () => {
    const r = parse("maptap-leading-commentary.txt");
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0].score).toBe(780);
    expect(r.entries[0].puzzleDate).toBe("2026-09-15");
  });

  it("reports a missing final score line", () => {
    const r = parse("maptap-missing-final-score.txt");
    expect(r.entries).toHaveLength(0);
    expect(r.failures[0].issues[0].code).toBe("missing-score");
  });
});

describe("Krillion", () => {
  it("parses the daily puzzle and derives its date from the number", () => {
    const e = parse("krillion-daily-shortcodes.txt").entries[0];
    expect(e.game).toBe("krillion");
    expect(e.score).toBe(185);
    expect(e.puzzleNumber).toBe(65);
    expect(e.puzzleDate).toBe("2026-09-18");
    expect(e.puzzleDateSource).toBe("puzzle-number");
  });

  it("parses Unicode tiles identically", () => {
    const a = parse("krillion-daily-shortcodes.txt").entries[0];
    const b = parse("krillion-daily-unicode.txt").entries[0];
    expect(b.score).toBe(a.score);
    expect(b.detail).toEqual(a.detail);
  });

  it("reads the 🤡 \"Too Clever\" tile as part of the tile row", () => {
    const e = parse("krillion-too-clever-unicode.txt").entries[0];
    expect(e.score).toBe(500);
    expect(e.detail).toEqual({
      kind: "krillion",
      tiles: [
        "clown_face",
        "izakaya_lantern",
        "izakaya_lantern",
        "squid",
        "izakaya_lantern",
        "izakaya_lantern",
        "izakaya_lantern",
      ],
      infinite: false,
    });
    expect(e.sourceText.split("\n")).toHaveLength(4);
  });

  it("survives commentary sharing the anchor's line", () => {
    const e = parse("krillion-inline-commentary.txt").entries[0];
    expect(e.score).toBe(180);
    expect(e.puzzleNumber).toBe(62);
    expect(e.puzzleDate).toBe("2026-09-15");
  });

  it("treats infinite mode as its own non-daily game", () => {
    const e = parse("krillion-infinite.txt").entries[0];
    expect(e.game).toBe("krillion_infinite");
    expect(e.score).toBe(290);
    // #1 of a per-player run maps to no calendar date.
    expect(e.puzzleDateSource).toBe("submission-date");
  });
});

describe("Size It Up", () => {
  it("parses the newer 5-square layout and validates the row sum", () => {
    const e = parse("sizeitup-grid5-with-row-scores.txt").entries[0];
    expect(e.score).toBe(262);
    expect(e.detail).toMatchObject({
      kind: "size_it_up",
      variant: "grid5",
      rowScores: [24, 56, 0, 100, 82],
    });
    expect(e.issues).toHaveLength(0);
  });

  it("keeps each grid5 row's squares for the breakdown", () => {
    const e = parse("sizeitup-grid5-with-row-scores.txt").entries[0];
    const grid = e.detail?.kind === "size_it_up" ? e.detail.grid : undefined;
    expect(grid).toHaveLength(5);
    expect(grid![1]).toEqual([
      "large_red_square",
      "large_red_square",
      "large_red_square",
      "white_large_square",
      "white_large_square",
    ]);
  });

  it("parses the older 10-square bar layout without summing rows", () => {
    const e = parse("sizeitup-bar10-no-row-scores.txt").entries[0];
    expect(e.score).toBe(335);
    expect(e.detail).toMatchObject({ kind: "size_it_up", variant: "bar10" });
    const grid = e.detail?.kind === "size_it_up" ? e.detail.grid : undefined;
    expect(grid?.map((row) => row.length)).toEqual([10, 10, 10, 10, 10]);
    expect(grid?.map((row) => row.filter((t) => t === "large_red_square").length))
      .toEqual([8, 9, 6, 6, 4]);
    // The bars are a rounded rendering, not data — no sum check may fire.
    expect(e.issues.map((i) => i.code)).not.toContain("row-sum-mismatch");
  });

  it("warns but still parses when rows disagree with the overall", () => {
    const e = parse("sizeitup-row-sum-mismatch.txt").entries[0];
    expect(e.score).toBe(999);
    expect(e.issues.map((i) => i.code)).toContain("row-sum-mismatch");
  });

  it("falls back to the submission day when pasted alone", () => {
    const e = parse("sizeitup-grid5-with-row-scores.txt").entries[0];
    expect(e.puzzleDateSource).toBe("submission-date");
    expect(e.dateConfidence).toBe("assumed");
    expect(e.puzzleDate).toBe("2026-09-18");
  });

  it("falls back to the caller's date instead when recording a past day", () => {
    const e = parsePaste(fixture("sizeitup-grid5-with-row-scores.txt"), {
      submittedAt: SUBMITTED_AT,
      fallbackDate: asCivil("2026-09-15"),
    }).entries[0];
    expect(e.puzzleDate).toBe("2026-09-15");
    expect(e.puzzleDateSource).toBe("submission-date");
  });

  it("still prefers a sibling's date over the caller's", () => {
    const siu = parsePaste(fixture("multi-all-five-games.txt"), {
      submittedAt: SUBMITTED_AT,
      fallbackDate: asCivil("2026-09-01"),
    }).entries.find((e) => e.game === "size_it_up")!;
    expect(siu.puzzleDate).toBe("2026-09-16");
    expect(siu.puzzleDateSource).toBe("sibling-inference");
  });

  describe("dated Magnitudle layout", () => {
    const ON_THE_DAY = new Date("2026-11-03T16:30:00Z");
    const parseOnTheDay = (text: string) =>
      parsePaste(text, { submittedAt: ON_THE_DAY });

    it("reads the score and per-row numbers", () => {
      const r = parseOnTheDay(fixture("sizeitup-magnitudle-dated.txt"));
      expect(r.status).toBe("ok");
      expect(r.entries).toHaveLength(1);
      const e = r.entries[0];
      expect(e.game).toBe("size_it_up");
      expect(e.score).toBe(203);
      expect(e.detail).toMatchObject({
        kind: "size_it_up",
        variant: "grid5",
        rowScores: [34, 0, 88, 23, 58],
      });
      expect(e.issues).toHaveLength(0);
    });

    it("takes the date from the text instead of assuming it", () => {
      const e = parseOnTheDay(fixture("sizeitup-magnitudle-dated.txt")).entries[0];
      expect(e.puzzleDate).toBe("2026-11-03");
      expect(e.puzzleDateSource).toBe("explicit");
      expect(e.dateConfidence).toBe("high");
    });

    it("keeps its own date over a sibling's", () => {
      // Globle fixture is dated 2026-09-18; Size It Up's own line must win.
      const r = parseOnTheDay(
        fixture("globle-with-stats-header.txt") +
          "\n" +
          fixture("sizeitup-magnitudle-dated.txt"),
      );
      const siu = r.entries.find((e) => e.game === "size_it_up")!;
      expect(siu.puzzleDate).toBe("2026-11-03");
      expect(siu.puzzleDateSource).toBe("explicit");
    });

    it("warns when the printed date is in the future", () => {
      // SUBMITTED_AT is 2026-09-18, well before the fixture's date.
      const e = parse("sizeitup-magnitudle-dated.txt").entries[0];
      expect(e.score).toBe(203);
      expect(e.issues.map((i) => i.code)).toContain("future-date");
    });
  });
});

describe("Globle", () => {
  it("parses with the stats header", () => {
    const e = parse("globle-with-stats-header.txt").entries[0];
    expect(e.score).toBe(5);
    expect(e.puzzleDate).toBe("2026-09-18");
    expect(e.puzzleDateSource).toBe("explicit");
  });

  it("parses without the header", () => {
    const e = parse("globle-no-header.txt").entries[0];
    expect(e.score).toBe(6);
    expect(e.puzzleDate).toBe("2026-09-15");
  });

  it("handles a tile row wrapped across two lines", () => {
    const e = parse("globle-wrapped-two-line-row.txt").entries[0];
    expect(e.score).toBe(9);
    expect(e.detail).toMatchObject({ kind: "globle", freeform: false });
    if (e.detail?.kind === "globle") expect(e.detail.tiles).toHaveLength(9);
  });

  it("never mistakes the streak or the lifetime average for the score", () => {
    const e = parse("globle-with-stats-header.txt").entries[0];
    expect(e.score).toBe(5);
    expect(e.score).not.toBe(9.38);
    if (e.detail?.kind === "globle") {
      expect(e.detail.streak).toBe(5);
      expect(e.detail.lifetimeAvgGuesses).toBe(9.38);
    }
  });

  it("parses Unicode emoji identically", () => {
    const e = parse("globle-unicode-emoji.txt").entries[0];
    expect(e.score).toBe(5);
    expect(e.puzzleDate).toBe("2026-09-18");
  });
});

describe("Globle freeform", () => {
  it("reads a typed score at low confidence", () => {
    const e = parse("globle-freeform-in-9.txt").entries[0];
    expect(e.game).toBe("globle");
    expect(e.score).toBe(9);
    expect(e.scoreConfidence).toBe("low");
    expect(e.detail).toMatchObject({ freeform: true });
  });

  it("reads the 'N guesses' phrasing", () => {
    expect(parse("globle-freeform-20-guesses.txt").entries[0].score).toBe(20);
  });

  it("tolerates the recurring 'Globe' typo", () => {
    expect(parse("globle-freeform-globe-typo.txt").entries[0].score).toBe(9);
  });

  it("dates a typed score to the caller's fallback day", () => {
    const e = parsePaste(fixture("globle-freeform-in-9.txt"), {
      submittedAt: SUBMITTED_AT,
      fallbackDate: asCivil("2026-09-15"),
    }).entries[0];
    expect(e.puzzleDate).toBe("2026-09-15");
  });

  it("rejects a puzzle number posing as a score", () => {
    const r = parse("globle-freeform-rejected-puzzle-number.txt");
    expect(r.entries).toHaveLength(0);
  });
});

describe("Fermi", () => {
  it("parses rounds, score and percentile", () => {
    const e = parse("fermi-basic-3-rounds.txt").entries[0];
    expect(e.score).toBeCloseTo(2.28);
    expect(e.puzzleNumber).toBe(53);
    expect(e.puzzleDate).toBe("2026-09-17");
    expect(e.detail).toMatchObject({
      kind: "fermi",
      rounds: [1.67, 1.83, 3.35],
      percentile: 10,
    });
  });

  it("parses comma-separated multipliers", () => {
    const e = parse("fermi-comma-separated-huge.txt").entries[0];
    expect(e.score).toBe(349);
    if (e.detail?.kind === "fermi") expect(e.detail.rounds).toContain(266667);
  });

  it("parses rounds with direction arrows", () => {
    const r = parsePaste(fixture("fermi-direction-arrows.txt"), {
      submittedAt: new Date("2026-11-06T21:58:37Z"),
    });
    expect(r.failures).toHaveLength(0);
    const e = r.entries[0];
    expect(e.score).toBeCloseTo(1.56);
    expect(e.puzzleNumber).toBe(103);
    expect(e.puzzleDate).toBe("2026-11-06");
    expect(e.issues).toEqual([]);
    expect(e.detail).toMatchObject({
      kind: "fermi",
      rounds: [1.3, 2.61, 1.11],
      percentile: 9,
    });
  });

  it("parses an exact round marked with =", () => {
    const r = parsePaste(fixture("fermi-exact-round.txt"), {
      submittedAt: new Date("2026-11-11T20:00:00Z"),
    });
    expect(r.failures).toHaveLength(0);
    const e = r.entries[0];
    expect(e.score).toBeCloseTo(12.8);
    expect(e.puzzleNumber).toBe(108);
    expect(e.puzzleDate).toBe("2026-11-11");
    expect(e.issues).toEqual([]);
    expect(e.detail).toMatchObject({
      kind: "fermi",
      rounds: [10.6, 1, 196],
      percentile: 19,
    });
  });

  it("reports a missing total line", () => {
    const r = parse("fermi-missing-total-line.txt");
    expect(r.entries).toHaveLength(0);
    expect(r.failures[0].issues[0].code).toBe("missing-score");
  });
});

describe("DailyTens", () => {
  /** Shared on the puzzle's own day, so no out-of-range warning fires. */
  const parseOn13th = (name: string) =>
    parsePaste(fixture(name), { submittedAt: new Date("2026-11-13T21:19:54Z") });

  it("scores the trophy count and dates the puzzle from its number", () => {
    const r = parseOn13th("dailytens-unicode.txt");
    expect(r.status).toBe("ok");
    expect(r.entries).toHaveLength(1);
    const e = r.entries[0];
    expect(e.game).toBe("daily_tens");
    expect(e.score).toBe(6);
    expect(e.puzzleNumber).toBe(921);
    expect(e.puzzleDate).toBe("2026-11-13");
    expect(e.puzzleDateSource).toBe("puzzle-number");
    expect(e.issues).toEqual([]);
    expect(e.detail).toEqual({
      kind: "daily_tens",
      grid: [
        ["trophy", "trophy"],
        ["x", "trophy"],
        ["trophy", "trophy"],
        ["trophy", "x"],
        ["x", "x"],
      ],
    });
  });

  it("parses the Slack shortcode form under commentary", () => {
    const r = parseOn13th("dailytens-slack-shortcodes.txt");
    expect(r.failures).toHaveLength(0);
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0].score).toBe(3);
    expect(r.entries[0].puzzleDate).toBe("2026-11-13");
  });

  it("rejects a grid that isn't ten answers rather than scoring the gap as misses", () => {
    const r = parseOn13th("dailytens-truncated-grid.txt");
    expect(r.entries).toHaveLength(0);
    expect(r.failures.map((f) => f.issues[0].code)).toEqual(["tile-count-mismatch"]);
  });

  it("reports a header with no grid", () => {
    const r = parsePaste("DailyTens #921\n\nhttps://dailytens.com/", {
      submittedAt: new Date("2026-11-13T21:19:54Z"),
    });
    expect(r.entries).toHaveLength(0);
    expect(r.failures[0].issues[0].code).toBe("missing-score");
  });

  it("leaves a mention in chatter unrecognized", () => {
    const r = parseOn13th("dailytens-anchor-in-prose.txt");
    expect(r.entries).toHaveLength(0);
    expect(r.failures).toHaveLength(0);
  });

  it("warns when the puzzle number lands far from the submission day", () => {
    // Fixtures' default clock is September, two months before #921.
    const e = parse("dailytens-unicode.txt").entries[0];
    expect(e.issues.map((i) => i.code)).toEqual(["puzzle-number-out-of-range"]);
  });

  it("parses alongside another game in one paste", () => {
    const r = parsePaste(
      `${fixture("fermi-exact-round.txt")}\n${fixture("dailytens-unicode.txt")}`,
      { submittedAt: new Date("2026-11-13T21:19:54Z") },
    );
    expect(r.entries.map((e) => e.game).sort()).toEqual(["daily_tens", "fermi"]);
    expect(r.entries.find((e) => e.game === "daily_tens")!.score).toBe(6);
  });
});

describe("multi-game pastes", () => {
  it("parses all five games from one blob", () => {
    const r = parse("multi-all-five-games.txt");
    expect(r.entries.map((e) => e.game).sort()).toEqual([
      "fermi",
      "globle",
      "krillion",
      "maptap",
      "size_it_up",
    ]);
    const by = Object.fromEntries(r.entries.map((e) => [e.game, e]));
    expect(by.maptap.score).toBe(592);
    expect(by.globle.score).toBe(9);
    expect(by.krillion.score).toBe(170);
    expect(by.fermi.score).toBeCloseTo(3.63);
    expect(by.size_it_up.score).toBe(296);
  });

  it("dates Size It Up from a sibling game rather than today", () => {
    const r = parse("multi-all-five-games.txt");
    const siu = r.entries.find((e) => e.game === "size_it_up")!;
    expect(siu.puzzleDate).toBe("2026-09-16");
    expect(siu.puzzleDateSource).toBe("sibling-inference");
    expect(siu.dateConfidence).toBe("high");
  });
});

describe("junk and robustness", () => {
  it("returns empty for pure commentary", () => {
    const r = parse("junk-pure-commentary.txt");
    expect(r.status).toBe("empty");
    expect(r.entries).toHaveLength(0);
  });

  it("does not turn talking about a game into a score", () => {
    const r = parse("junk-mentions-game-name-only.txt");
    expect(r.entries).toHaveLength(0);
    // Prose before the anchor softens it to unrecognized rather than an error.
    expect(r.failures).toHaveLength(0);
  });

  it("handles an empty paste", () => {
    const r = parsePaste("", { submittedAt: SUBMITTED_AT });
    expect(r.status).toBe("empty");
  });

  it("never throws on any truncation of any fixture", () => {
    for (const name of fixtureNames()) {
      const lines = fixture(name).split("\n");
      for (let k = 0; k <= lines.length; k++) {
        const input = lines.slice(0, k).join("\n");
        expect(() =>
          parsePaste(input, { submittedAt: SUBMITTED_AT }),
        ).not.toThrow();
      }
    }
  });

  it("handles CRLF and non-breaking spaces", () => {
    const crlf = fixture("maptap-slack-shortcodes.txt").replace(/\n/g, "\r\n");
    expect(parsePaste(crlf, { submittedAt: SUBMITTED_AT }).entries[0].score).toBe(872);
    const nbsp = fixture("krillion-daily-shortcodes.txt").replace(/ /g, " ");
    expect(parsePaste(nbsp, { submittedAt: SUBMITTED_AT }).entries[0].score).toBe(185);
  });
});
