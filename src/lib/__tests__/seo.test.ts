import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRobotsConfig,
  buildSitemapEntries,
  evaluateRequestHostPolicy,
} from "../seo.ts";
import { WORLD_COUNTRIES } from "../world/countries.ts";

describe("Technical SEO: Sitemap, Robots, and Host Canonicalization", () => {
  it("buildSitemapEntries returns exactly 22 clean HTTPS canonical URLs without fabricated lastModified", () => {
    const entries = buildSitemapEntries();
    assert.equal(entries.length, 22);

    const urls = entries.map((entry) => entry.url);
    assert.equal(new Set(urls).size, 22);

    assert.ok(urls.includes("https://filmrecommender.com/"));
    assert.ok(urls.includes("https://filmrecommender.com/world-cinema"));
    assert.ok(
      urls.includes("https://filmrecommender.com/mood-movie-recommendations")
    );
    assert.ok(urls.includes("https://filmrecommender.com/hidden-gem-movies"));
    assert.ok(
      urls.includes("https://filmrecommender.com/recent-movie-recommendations")
    );
    assert.ok(
      urls.includes("https://filmrecommender.com/action-movie-recommendations")
    );
    assert.ok(
      urls.includes("https://filmrecommender.com/movies-under-90-minutes")
    );
    assert.ok(
      urls.includes("https://filmrecommender.com/thrillers-under-100-minutes")
    );
    assert.ok(
      urls.includes("https://filmrecommender.com/horror-movies-based-on-true-stories")
    );
    assert.ok(
      urls.includes("https://filmrecommender.com/date-night-movies-neither-has-seen")
    );

    for (const entry of entries) {
      assert.ok(entry.url.startsWith("https://filmrecommender.com/"));
      assert.ok(!entry.url.includes("?"));
      if (entry.url !== "https://filmrecommender.com/") {
        assert.ok(
          !entry.url.endsWith("/"),
          `Non-root URL should not end with slash: ${entry.url}`
        );
      }
      assert.equal(entry.lastModified, undefined);
    }
  });

  it("all WORLD_COUNTRIES slugs are strictly lowercase URL-safe", () => {
    for (const country of WORLD_COUNTRIES) {
      assert.match(country.slug, /^[a-z0-9-]+$/);
    }
  });

  it("buildRobotsConfig allows query-string crawling for favicons/canonicals and disallows /api/", () => {
    const prevBranch = process.env.WORKERS_CI_BRANCH;
    const prevPages = process.env.CF_PAGES_BRANCH;

    try {
      delete process.env.WORKERS_CI_BRANCH;
      delete process.env.CF_PAGES_BRANCH;

      const prodRobots = buildRobotsConfig();
      assert.equal(
        prodRobots.sitemap,
        "https://filmrecommender.com/sitemap.xml"
      );
      assert.equal("host" in prodRobots, false);
      assert.ok(!Array.isArray(prodRobots.rules));

      const rule = prodRobots.rules as {
        userAgent?: string | string[];
        allow?: string | string[];
        disallow?: string | string[];
      };
      assert.equal(rule.userAgent, "*");
      assert.equal(rule.allow, "/");
      assert.deepEqual(rule.disallow, ["/api/"]);

      process.env.WORKERS_CI_BRANCH = "feature-test";
      const previewRobots = buildRobotsConfig();
      assert.deepEqual(previewRobots.rules, {
        userAgent: "*",
        disallow: "/",
      });
    } finally {
      if (prevBranch === undefined) {
        delete process.env.WORKERS_CI_BRANCH;
      } else {
        process.env.WORKERS_CI_BRANCH = prevBranch;
      }
      if (prevPages === undefined) {
        delete process.env.CF_PAGES_BRANCH;
      } else {
        process.env.CF_PAGES_BRANCH = prevPages;
      }
    }
  });

  it("evaluateRequestHostPolicy enforces single-hop HTTPS apex redirects and noindex on non-canonical hosts/APIs", () => {
    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "filmrecommender.com",
        protoHeader: "http",
        cfVisitorHeader: '{"scheme":"http"}',
        urlProtocol: "http:",
        pathname: "/world-cinema/",
        search: "",
        method: "GET",
      }),
      {
        action: "redirect",
        location: "https://filmrecommender.com/world-cinema",
        status: 301,
      }
    );

    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "www.filmrecommender.com",
        protoHeader: "https",
        cfVisitorHeader: '{"scheme":"https"}',
        urlProtocol: "https:",
        pathname: "/hidden-gem-movies",
        search: "?utm=1",
        method: "GET",
      }),
      {
        action: "redirect",
        location: "https://filmrecommender.com/hidden-gem-movies?utm=1",
        status: 301,
      }
    );

    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "filmrecommender.com",
        protoHeader: "http",
        cfVisitorHeader: '{"scheme":"http"}',
        urlProtocol: "http:",
        pathname: "/api/ai-vibe",
        search: "",
        method: "POST",
      }),
      {
        action: "redirect",
        location: "https://filmrecommender.com/api/ai-vibe",
        status: 308,
      }
    );

    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "filmrecommender.com",
        protoHeader: null,
        cfVisitorHeader: '{"scheme":"https"}',
        urlProtocol: "https:",
        pathname: "/",
        search: "",
        method: "GET",
      }),
      {
        action: "next",
        noindex: false,
      }
    );

    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "filmrecommender.com",
        protoHeader: null,
        cfVisitorHeader: '{"scheme":"https"}',
        urlProtocol: "https:",
        pathname: "/api/world-cinema",
        search: "?country=JP",
        method: "GET",
      }),
      {
        action: "next",
        noindex: true,
      }
    );

    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "movie-recs.user.workers.dev",
        protoHeader: "https",
        cfVisitorHeader: '{"scheme":"https"}',
        urlProtocol: "https:",
        pathname: "/",
        search: "",
        method: "GET",
      }),
      {
        action: "next",
        noindex: true,
      }
    );

    assert.deepEqual(
      evaluateRequestHostPolicy({
        hostHeader: "localhost:3000",
        protoHeader: null,
        cfVisitorHeader: null,
        urlProtocol: "http:",
        pathname: "/",
        search: "",
        method: "GET",
      }),
      {
        action: "next",
        noindex: false,
      }
    );
  });
});
