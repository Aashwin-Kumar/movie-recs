import assert from "node:assert/strict";
import test from "node:test";
import {
  EVERGREEN_LOADER_FACTS,
  pickLoaderFact,
  type LoaderFact,
} from "../../data/loaderFacts.ts";
import {
  buildNewsPayload,
  decodeHtmlEntities,
  parseRssTitles,
  trimHeadline,
} from "../../../scripts/fetch-movie-news.mjs";

test("EVERGREEN_LOADER_FACTS contains 5 tips and 50 movie fun facts", () => {
  assert.equal(EVERGREEN_LOADER_FACTS.length, 55);
  assert.equal(EVERGREEN_LOADER_FACTS.filter((f) => f.type === "tip").length, 5);
  assert.equal(EVERGREEN_LOADER_FACTS.filter((f) => f.type === "fact").length, 50);
  const uniqueIds = new Set(EVERGREEN_LOADER_FACTS.map((f) => f.id));
  assert.equal(uniqueIds.size, 55);
});

test("pickLoaderFact honors 70/30 weighting and never repeats the same fact back-to-back", () => {
  const liveNews: LoaderFact[] = [
    { id: "news-1", type: "news", text: "Cinema buzz: Dune Messiah sets filming dates." },
    { id: "news-2", type: "news", text: "Now playing: Indie sci-fi sleeper tops arthouses." },
  ];
  const shown = new Set<string>();

  // rng < 0.30 picks from liveNews
  const newsPick = pickLoaderFact({
    liveNews,
    shownIds: shown,
    lastShownId: null,
    rng: () => 0.1,
  });
  assert.equal(newsPick.type, "news");

  // rng >= 0.30 picks from EVERGREEN_LOADER_FACTS
  const evergreenPick = pickLoaderFact({
    liveNews,
    shownIds: shown,
    lastShownId: newsPick.id,
    rng: () => 0.5,
  });
  assert.notEqual(evergreenPick.type, "news");

  // Exhaust all items and confirm wrap-around never picks lastShownId immediately
  for (const item of [...EVERGREEN_LOADER_FACTS, ...liveNews]) {
    shown.add(item.id);
  }
  const wrapped = pickLoaderFact({
    liveNews,
    shownIds: shown,
    lastShownId: "fact-50",
    rng: () => 0.999,
  });
  assert.notEqual(wrapped.id, "fact-50");
});

test("fetch-movie-news helpers parse CDATA/entities, drop noise, and trim cleanly <= 105 chars", () => {
  const xml = `
    <rss><channel>
      <item><title><![CDATA[Christopher Nolan&#8217;s Next Odyssey Mystery Casts Leads &amp; Starts Shoot]]></title></item>
      <item><title>Studio Quarterly Earnings Beat Estimates Amid Restructuring</title></item>
      <item><title>Listen to Our Latest Weekly Film Podcast Newsletter Promo</title></item>
      <item><title>Veteran Actor Passes Away: Obituary and Tribute</title></item>
      <item><title><![CDATA[A Very Long Movie Headline About An Unexpected Film Festival Winner That Easily Exceeds One Hundred And Five Characters In Total Length]]></title></item>
    </channel></rss>
  `;

  const titles = parseRssTitles(xml);
  assert.equal(titles.length, 2);
  assert.equal(
    titles[0],
    "Christopher Nolan’s Next Odyssey Mystery Casts Leads & Starts Shoot"
  );

  const payload = buildNewsPayload(titles, "2026-12-18T02:00:00.000Z");
  assert.equal(payload.items.length, 2);
  assert.equal(payload.items[0].id, "news-1");
  assert.ok(payload.items[0].text.startsWith("Cinema buzz: "));
  assert.ok(payload.items[1].text.startsWith("Now playing: "));
  assert.equal(
    decodeHtmlEntities("<![CDATA[&quot;Hello&#8217;s&quot;]]>"),
    '"Hello’s"'
  );
  assert.ok(trimHeadline(titles[1], 105).length <= 105);
  assert.ok(trimHeadline(titles[1], 105).endsWith("…"));
});
