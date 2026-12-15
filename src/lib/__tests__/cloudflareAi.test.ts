import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  CLOUDFLARE_AI_MODEL,
  clearVibeCache,
  parseMovieVibeWithCloudflareAi,
  parseVibeDeterministically,
  sanitizeAiPreferences,
  type AiBinding,
} from "../cloudflareAi.ts";

describe("Cloudflare Workers AI — Vibe Search Parser", () => {
  beforeEach(() => {
    clearVibeCache();
  });

  it("uses Gemma 4 26B-A4B via Cloudflare Workers AI binding and caches repeat queries (0 extra Neurons)", async () => {
    let callCount = 0;
    const mockAi: AiBinding = {
      async run(model, inputs) {
        callCount++;
        assert.equal(model, CLOUDFLARE_AI_MODEL);
        assert.equal(inputs.max_tokens, 200);
        assert.deepEqual(inputs.chat_template_kwargs, { enable_thinking: false });
        return {
          response: JSON.stringify({
            mood: "mind-bending",
            occasion: "alone",
            discoveryMode: "hidden-gems",
            format: "movies",
            genre: "Sci-Fi",
            language: "ko",
            runtime: "standard",
            releasePeriod: "2010s",
            summary: "Mind-bending Korean sci-fi hidden gems from the 2010s",
          }),
        };
      },
    };

    const first = await parseMovieVibeWithCloudflareAi(
      "Mind-bending Korean sci-fi hidden gem from the 2010s",
      { aiBinding: mockAi }
    );
    assert.equal(first.source, "cloudflare-ai");
    assert.equal(first.model, CLOUDFLARE_AI_MODEL);
    assert.equal(first.preferences.mood, "mind-bending");
    assert.equal(first.preferences.discoveryMode, "hidden-gems");
    assert.equal(first.preferences.language, "ko");
    assert.equal(first.preferences.releasePeriod, "2010s");
    assert.equal(callCount, 1);

    // Normalized repeat query must hit LRU cache without invoking AI again
    const second = await parseMovieVibeWithCloudflareAi(
      "  mind-bending   korean sci-fi hidden gem from the 2010s!! ",
      { aiBinding: mockAi }
    );
    assert.equal(second.source, "cache");
    assert.deepEqual(second.preferences, first.preferences);
    assert.equal(callCount, 1);
  });

  it("strictly sanitizes invalid/hallucinated enum values from LLM output", () => {
    const fallback = parseVibeDeterministically("funny family movie").preferences;
    const { preferences } = sanitizeAiPreferences(
      {
        mood: "super-ultra-chaos", // invalid
        occasion: "aliens", // invalid
        discoveryMode: "hidden-gems", // valid
        format: "tv-shows", // invalid
        genre: "NotARealGenre", // invalid
        language: "klingon", // invalid
        runtime: "short", // valid
        releasePeriod: "1800s", // invalid
      },
      fallback
    );

    assert.equal(preferences.mood, "funny");
    assert.equal(preferences.occasion, "family");
    assert.equal(preferences.discoveryMode, "hidden-gems");
    assert.equal(preferences.format, "movies");
    assert.equal(preferences.genre, "");
    assert.equal(preferences.language, "en");
    assert.equal(preferences.runtime, "short");
    assert.equal(preferences.releasePeriod, "any");
  });

  it("falls back cleanly to deterministic parsing when Workers AI throws or is unavailable", async () => {
    const failingAi: AiBinding = {
      async run() {
        throw new Error("RATE_LIMIT_EXCEEDED");
      },
    };

    const res = await parseMovieVibeWithCloudflareAi(
      "Cozy Japanese animation for family under 95 min",
      { aiBinding: failingAi }
    );

    assert.equal(res.source, "fallback");
    assert.equal(res.model, null);
    assert.equal(res.preferences.mood, "relaxing");
    assert.equal(res.preferences.format, "animation");
    assert.equal(res.preferences.occasion, "family");
    assert.equal(res.preferences.language, "ja");
    assert.equal(res.preferences.runtime, "short");
  });
});
