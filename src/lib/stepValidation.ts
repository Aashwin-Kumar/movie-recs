export type DiscoveryStepNumber = 1 | 2 | 3;

export interface StepCompletionState {
  hasPickedMood: boolean;
  hasPickedOccasion: boolean;
}

/**
 * Returns the first mandatory step that has not been completed yet,
 * or `null` when both Mood (Step 1) and Occasion (Step 2) are completed.
 */
export function getFirstIncompleteStep(
  completion: StepCompletionState
): 1 | 2 | null {
  if (!completion.hasPickedMood) return 1;
  if (!completion.hasPickedOccasion) return 2;
  return null;
}

/**
 * Enforces sequential step progression:
 * - Step 1 (Mood) is always accessible.
 * - Step 2 (Occasion) requires Step 1 (Mood) to be completed.
 * - Step 3 (Discovery Style + Filters) requires both Step 1 and Step 2.
 */
export function canAccessDiscoveryStep(
  targetStep: DiscoveryStepNumber,
  completion: StepCompletionState
): boolean {
  if (targetStep === 1) return true;
  if (targetStep === 2) return completion.hasPickedMood;
  return completion.hasPickedMood && completion.hasPickedOccasion;
}

/**
 * Returns true only when all mandatory steps (Mood + Occasion) are completed
 * before generating recommendations from the 3-step flow.
 */
export function canGenerateRecommendations(
  completion: StepCompletionState
): boolean {
  return completion.hasPickedMood && completion.hasPickedOccasion;
}

/**
 * Resolves a requested step to the nearest valid accessible step,
 * preventing users from landing on Step 2 or Step 3 without completing prior steps.
 */
export function resolveSafeDiscoveryStep(
  requestedStep: DiscoveryStepNumber,
  completion: StepCompletionState
): DiscoveryStepNumber {
  if (canAccessDiscoveryStep(requestedStep, completion)) {
    return requestedStep;
  }
  return getFirstIncompleteStep(completion) ?? 1;
}
