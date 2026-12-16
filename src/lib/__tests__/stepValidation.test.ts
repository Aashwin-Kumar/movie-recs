import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAccessDiscoveryStep,
  canGenerateRecommendations,
  getFirstIncompleteStep,
  resolveSafeDiscoveryStep,
} from "../stepValidation.ts";

describe("Discovery Step Validation & Navigation Gating", () => {
  it("blocks direct navigation to Step 2 and Step 3 before Step 1 (Mood) is picked", () => {
    const state = { hasPickedMood: false, hasPickedOccasion: false };
    assert.equal(canAccessDiscoveryStep(1, state), true);
    assert.equal(canAccessDiscoveryStep(2, state), false);
    assert.equal(canAccessDiscoveryStep(3, state), false);
    assert.equal(canGenerateRecommendations(state), false);
    assert.equal(getFirstIncompleteStep(state), 1);
    assert.equal(resolveSafeDiscoveryStep(3, state), 1);
    assert.equal(resolveSafeDiscoveryStep(2, state), 1);
  });

  it("allows Step 2 after Mood is picked, but still blocks Step 3 until Occasion is picked", () => {
    const state = { hasPickedMood: true, hasPickedOccasion: false };
    assert.equal(canAccessDiscoveryStep(1, state), true);
    assert.equal(canAccessDiscoveryStep(2, state), true);
    assert.equal(canAccessDiscoveryStep(3, state), false);
    assert.equal(canGenerateRecommendations(state), false);
    assert.equal(getFirstIncompleteStep(state), 2);
    assert.equal(resolveSafeDiscoveryStep(3, state), 2);
  });

  it("allows all steps and recommendation generation once Mood and Occasion are completed", () => {
    const state = { hasPickedMood: true, hasPickedOccasion: true };
    assert.equal(canAccessDiscoveryStep(1, state), true);
    assert.equal(canAccessDiscoveryStep(2, state), true);
    assert.equal(canAccessDiscoveryStep(3, state), true);
    assert.equal(canGenerateRecommendations(state), true);
    assert.equal(getFirstIncompleteStep(state), null);
    assert.equal(resolveSafeDiscoveryStep(3, state), 3);
    assert.equal(resolveSafeDiscoveryStep(1, state), 1);
  });
});
