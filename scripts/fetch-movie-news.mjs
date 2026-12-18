#!/usr/bin/env node
/**
 * Fetches daily film headlines from Variety & IndieWire RSS feeds (zero external deps),
 * filters out non-movie noise, trims to 105 chars, and writes public/news-facts.json.
 * Fail-safe: preserves existing public/news-facts.json and exits 0 if all feeds fail.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, "..", "public", "news-facts.json");

export const RSS_FEEDS = [
  "https://variety.com/v/film/feed/",
  "https://www.indiewire.com/c/film/feed/",
];

const NOISE_PATTERN =
  /\b(dies at|dead at|obituary|passes away|rip\b|remembering\b|merger|acquisition|earnings|quarterly|stock\b|layoffs|ceo\b|executive|lawsuit|antitrust|podcast|newsletter|subscribe|watch live|livestream|how to watch|tv ratings|emmys|emmy\b|grammy|grammys|tony awards|billboard)\b/i;

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

export function decodeHtmlEntities(input) {
  return String(input)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (full, name) => {
      const found = NAMED_ENTITIES[name.toLowerCase()];
      return found !== undefined ? found : full;
    })
    .replace(/\s+/g, " ")
    .trim();
}

export function trimHeadline(text, maxLen = 105) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  const boundary = lastSpace > 45 ? sliced.slice(0, lastSpace) : sliced;
  return `${boundary.replace(/[,;:\-–—]+$/, "").trim()}…`;
}

export function parseRssTitles(xml) {
  if (!xml || typeof xml !== "string") return [];
  const titles = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const itemMatch of itemMatches) {
    const block = itemMatch[1] ?? "";
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch) continue;
    const decoded = decodeHtmlEntities(titleMatch[1]);
    if (decoded.length < 15 || NOISE_PATTERN.test(decoded)) continue;
    titles.push(decoded);
  }
  return titles;
}

export function buildNewsPayload(rawTitles, updatedAt = new Date().toISOString()) {
  const seen = new Set();
  const items = [];
  let idx = 0;

  for (const raw of rawTitles) {
    const normalizedKey = raw.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!normalizedKey || seen.has(normalizedKey)) continue;
    seen.add(normalizedKey);

    const trimmed = trimHeadline(raw, 105);
    const prefix = idx % 2 === 0 ? "Cinema buzz: " : "Now playing: ";
    idx += 1;

    items.push({
      id: `news-${items.length + 1}`,
      type: "news",
      text: `${prefix}${trimmed}`,
    });

    if (items.length >= 10) break;
  }

  return {
    updatedAt,
    items,
  };
}

async function fetchFeedXml(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "FilmRecommenderNewsBot/1.0 (+https://filmrecommender.com)",
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function runFetchMovieNews(outputPath = OUTPUT_PATH) {
  const collected = [];

  const settled = await Promise.allSettled(RSS_FEEDS.map((url) => fetchFeedXml(url)));
  for (const result of settled) {
    if (result.status === "fulfilled") {
      collected.push(...parseRssTitles(result.value));
    }
  }

  const payload = buildNewsPayload(collected);
  if (payload.items.length === 0) {
    console.warn(
      "[fetch-movie-news] No valid movie headlines fetched; keeping existing file untouched."
    );
    if (!existsSync(outputPath)) {
      mkdirSync(dirname(outputPath), { recursive: true });
      writeFileSync(outputPath, `${JSON.stringify({ updatedAt: null, items: [] }, null, 2)}\n`, "utf8");
    }
    return { updated: false, count: 0 };
  }

  let prevItemsJson = "";
  if (existsSync(outputPath)) {
    try {
      const existing = JSON.parse(readFileSync(outputPath, "utf8"));
      prevItemsJson = JSON.stringify(existing.items ?? []);
    } catch {
      prevItemsJson = "";
    }
  }

  if (prevItemsJson === JSON.stringify(payload.items)) {
    console.log("[fetch-movie-news] Headlines unchanged; skipping write.");
    return { updated: false, count: payload.items.length };
  }

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`[fetch-movie-news] Wrote ${payload.items.length} movie headlines to ${outputPath}`);
  return { updated: true, count: payload.items.length };
}

const isDirectRun =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  runFetchMovieNews().catch((err) => {
    console.warn("[fetch-movie-news] Non-fatal error:", err?.message ?? err);
    process.exit(0);
  });
}
