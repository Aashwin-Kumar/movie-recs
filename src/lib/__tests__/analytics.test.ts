import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GTM_ID,
  getGtmContainerId,
  shouldEnableGtm,
  trackEvent,
} from "../analytics.ts";

describe("getGtmContainerId", () => {
  it("returns default GTM ID when unset or blank", () => {
    assert.equal(getGtmContainerId(undefined), DEFAULT_GTM_ID);
    assert.equal(getGtmContainerId(""), DEFAULT_GTM_ID);
    assert.equal(getGtmContainerId("   "), DEFAULT_GTM_ID);
  });

  it("normalizes valid custom GTM IDs to uppercase", () => {
    assert.equal(getGtmContainerId(" gtm-abc123 "), "GTM-ABC123");
    assert.equal(getGtmContainerId("GTM-5GBFRHDZ"), "GTM-5GBFRHDZ");
  });

  it("returns null when explicitly disabled", () => {
    assert.equal(getGtmContainerId("off"), null);
    assert.equal(getGtmContainerId("FALSE"), null);
    assert.equal(getGtmContainerId("disabled"), null);
  });

  it("rejects invalid or unsafe container IDs", () => {
    assert.equal(getGtmContainerId("GTM-123');alert(1)//"), null);
    assert.equal(getGtmContainerId("G-12345678"), null);
    assert.equal(getGtmContainerId("<script>"), null);
  });
});

describe("shouldEnableGtm", () => {
  it("enables GTM on non-preview production builds with a valid ID", () => {
    assert.equal(
      shouldEnableGtm({
        nodeEnv: "production",
        isPreview: false,
        gtmId: DEFAULT_GTM_ID,
      }),
      true
    );
  });

  it("disables GTM on preview deployments", () => {
    assert.equal(
      shouldEnableGtm({
        nodeEnv: "production",
        isPreview: true,
        gtmId: DEFAULT_GTM_ID,
      }),
      false
    );
  });

  it("disables GTM in development unless debug is true", () => {
    assert.equal(
      shouldEnableGtm({
        nodeEnv: "development",
        isPreview: false,
        gtmId: DEFAULT_GTM_ID,
      }),
      false
    );
    assert.equal(
      shouldEnableGtm({
        nodeEnv: "development",
        isPreview: false,
        gtmId: DEFAULT_GTM_ID,
        debug: true,
      }),
      true
    );
  });

  it("disables GTM when container ID is null", () => {
    assert.equal(
      shouldEnableGtm({
        nodeEnv: "production",
        isPreview: false,
        gtmId: null,
        debug: true,
      }),
      false
    );
  });
});

describe("trackEvent", () => {
  it("is a safe no-op when window is undefined", () => {
    assert.doesNotThrow(() => {
      trackEvent("ai_vibe_search", { status: "success", latency_ms: 1200 });
    });
  });

  it("initializes dataLayer and pushes structured payload without undefined keys", () => {
    const globalRef = globalThis as unknown as {
      window?: { dataLayer?: Array<Record<string, unknown>> };
    };
    const previousWindow = globalRef.window;

    try {
      globalRef.window = {};
      trackEvent("ai_vibe_search", {
        status: "success",
        latency_ms: 2150,
        result_count: 3,
        optional_omit: undefined,
      });

      assert.ok(Array.isArray(globalRef.window.dataLayer));
      assert.equal(globalRef.window.dataLayer.length, 1);
      assert.deepEqual(globalRef.window.dataLayer[0], {
        event: "ai_vibe_search",
        status: "success",
        latency_ms: 2150,
        result_count: 3,
      });
      assert.equal("optional_omit" in globalRef.window.dataLayer[0], false);
    } finally {
      if (previousWindow === undefined) {
        delete globalRef.window;
      } else {
        globalRef.window = previousWindow;
      }
    }
  });
});
