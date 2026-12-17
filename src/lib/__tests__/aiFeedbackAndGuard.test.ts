import assert from "node:assert/strict";
import test from "node:test";
import { buildUserPreferenceHints, type AiFeedbackEntry } from "../aiFeedback.ts";
import { getRefreshPacingState, MAX_REFRESHES_PER_VIBE } from "../refreshGuard.ts";

function makeEntry(overrides: Partial<AiFeedbackEntry>): AiFeedbackEntry {
  return {
    id: "fb_1",
    timestamp: Date.now(),
    prompt: "90s thriller",
    rating: "spot_on",
    movieIds: [807],
    movieTitles: ["Se7en"],
    genres: ["Crime", "Thriller"],
    ...overrides,
  };
}

test("AI Feedback Loop: buildUserPreferenceHints synthesizes actionable taste signals", () => {
  assert.deepEqual(buildUserPreferenceHints([]), []);

  const entries: AiFeedbackEntry[] = [
    makeEntry({
      rating: "missed",
      missReason: "too_mainstream",
      movieTitles: ["Inception"],
    }),
    makeEntry({
      rating: "missed",
      missReason: "too_mainstream",
      movieTitles: ["The Dark Knight"],
    }),
    makeEntry({
      rating: "missed",
      missReason: "wrong_era_or_runtime",
    }),
    makeEntry({
      rating: "missed",
      missReason: "wrong_era_or_runtime",
    }),
    makeEntry({
      rating: "spot_on",
      movieTitles: ["The Chaser"],
      genres: ["Crime", "Thriller"],
    }),
  ];

  const hints = buildUserPreferenceHints(entries);
  assert.equal(hints.length, 3);
  assert.ok(hints.some((h) => h.includes("lesser-known hidden gems")));
  assert.ok(hints.some((h) => h.includes("release decade and runtime")));
  assert.ok(hints.some((h) => h.includes("The Chaser")));
});

test("AI Feedback Loop: buildUserPreferenceHints reflects spotOnReason and cross-pollinates tasteVector/noveltyBias", () => {
  const entries: AiFeedbackEntry[] = [
    makeEntry({
      rating: "spot_on",
      spotOnReason: "fresh_discovery",
      movieTitles: ["Memories of Murder"],
      genres: ["Crime", "Drama"],
    }),
    makeEntry({
      rating: "spot_on",
      spotOnReason: "watching_tonight",
      movieTitles: ["Cure"],
      genres: ["Mystery", "Thriller"],
    }),
  ];

  const hints = buildUserPreferenceHints(entries);
  assert.ok(hints.some((h) => h.includes("lesser-known hidden gems")));
  assert.ok(hints.some((h) => h.includes("Cure")));

  const tasteOnlyHints = buildUserPreferenceHints([], {
    noveltyBias: 0.04,
    tasteVector: [
      { key: "genre:53", weight: 1.4 },
      { key: "decade:1990s", weight: 1.1 },
    ],
  });
  assert.ok(tasteOnlyHints.some((h) => h.includes("lesser-known hidden gems")));
  assert.ok(tasteOnlyHints.some((h) => h.includes("Thriller") && h.includes("1990s")));
});

test("Anti-Rabbit-Hole Refresh Guard: enforces pacing stages, blocks infinite refreshes, and uses clean copy without em dashes", () => {
  assert.equal(MAX_REFRESHES_PER_VIBE, 3);

  const s0 = getRefreshPacingState(0);
  assert.equal(s0.canRefresh, true);
  assert.equal(s0.stage, "open");
  assert.equal(s0.remaining, 3);
  assert.equal(s0.buttonLabel, "Refresh All 3");
  assert.equal(s0.nudgeMessage, null);

  const s2 = getRefreshPacingState(2);
  assert.equal(s2.canRefresh, true);
  assert.equal(s2.stage, "last_call");
  assert.equal(s2.remaining, 1);
  assert.equal(s2.buttonLabel, "1 Fresh Set Left");
  assert.ok(s2.nudgeMessage !== null);
  assert.equal(s2.nudgeMessage.includes("—"), false);

  const s3 = getRefreshPacingState(3);
  assert.equal(s3.canRefresh, false);
  assert.equal(s3.stage, "paused");
  assert.equal(s3.remaining, 0);
  assert.equal(s3.buttonLabel, "12 Picks Explored");
  assert.ok(s3.nudgeMessage !== null);
  assert.equal(s3.nudgeMessage.includes("—"), false);

  const s4 = getRefreshPacingState(99);
  assert.equal(s4.canRefresh, false);
  assert.equal(s4.stage, "paused");
});
