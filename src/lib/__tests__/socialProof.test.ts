import assert from "node:assert/strict";
import test from "node:test";
import { buildMovieSocialProof, extractYouTubeVideoId } from "../socialProof.ts";

test("buildMovieSocialProof enforces strict community thresholds and avoids fake/tiny numbers", () => {
  // Below threshold (tiny counts like 2 or 4 must NOT be shown) -> falls back to verifiable TMDB proof
  const badgeLow = buildMovieSocialProof(
    {
      rating: 7.7,
      voteCount: 7432,
      popularity: 42,
      discoveryTier: "balanced",
    },
    { lockedIn24h: 2, saved7d: 4, spotOnCount: 5, missCount: 0 }
  );
  assert.deepEqual(badgeLow, {
    kind: "verified_audience",
    label: "Acclaimed · 7,400+ votes",
  });

  // Above threshold -> shows live FilmRecommender community stat
  const badgeLiveLocked = buildMovieSocialProof(
    { rating: 7.7, voteCount: 7432, popularity: 42 },
    { lockedIn24h: 14, saved7d: 25 }
  );
  assert.deepEqual(badgeLiveLocked, {
    kind: "community",
    label: "14 people picked this tonight",
  });

  const badgeLiveRatio = buildMovieSocialProof(
    { rating: 7.7, voteCount: 7432, popularity: 42 },
    { lockedIn24h: 1, spotOnCount: 16, missCount: 2 }
  );
  assert.deepEqual(badgeLiveRatio, {
    kind: "community",
    label: "89% rated this match Spot On",
  });
});

test("buildMovieSocialProof supports Day-1 hidden-gem, streaming, and safe null fallbacks", () => {
  const gem = buildMovieSocialProof({
    rating: 7.4,
    voteCount: 840,
    popularity: 12,
  });
  assert.deepEqual(gem, {
    kind: "hidden_gem",
    label: "Under-the-radar · 800+ votes",
  });

  const streaming = buildMovieSocialProof({
    rating: 6.9,
    voteCount: 210,
    popularity: 82,
  });
  assert.deepEqual(streaming, {
    kind: "trending",
    label: "Popular on streaming right now",
  });

  const ratedFallback = buildMovieSocialProof({
    rating: 6.9,
    voteCount: 640,
    popularity: 12,
  });
  assert.deepEqual(ratedFallback, {
    kind: "verified_audience",
    label: "Verified by 600+ viewers",
  });

  const zeroVotes = buildMovieSocialProof({
    rating: 7.4,
    voteCount: 0,
    popularity: 5,
  });
  assert.equal(zeroVotes, null);

  const unknown = buildMovieSocialProof({
    rating: null,
    voteCount: null,
    popularity: null,
  });
  assert.equal(unknown, null);
});

test("extractYouTubeVideoId parses watch/short/embed URLs and rejects search fallback URLs", () => {
  assert.equal(
    extractYouTubeVideoId("https://www.youtube.com/watch?v=pyWuHv2-Abk"),
    "pyWuHv2-Abk"
  );
  assert.equal(
    extractYouTubeVideoId("https://youtu.be/pyWuHv2-Abk?si=test"),
    "pyWuHv2-Abk"
  );
  assert.equal(
    extractYouTubeVideoId("https://www.youtube-nocookie.com/embed/pyWuHv2-Abk"),
    "pyWuHv2-Abk"
  );
  assert.equal(
    extractYouTubeVideoId("https://www.youtube.com/results?search_query=Train+to+Busan+trailer"),
    null
  );
  assert.equal(extractYouTubeVideoId(null), null);
});
