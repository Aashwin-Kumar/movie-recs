/**
 * Anti-Rabbit-Hole Refresh Pacing Helper.
 *
 * Allows 1 initial 3-pick slate + 3 fresh refreshes (4 sets = 12 picks per vibe),
 * then gently pauses refreshing and encourages users to compare unlocked sets
 * or let Luma pick one for them instead of endlessly scrolling.
 */

export const MAX_REFRESHES_PER_VIBE = 3;

export type RefreshPacingStage = "open" | "last_call" | "paused";

export interface RefreshPacingState {
  canRefresh: boolean;
  remaining: number;
  stage: RefreshPacingStage;
  buttonLabel: string;
  nudgeMessage: string | null;
}

export function getRefreshPacingState(refreshCount: number): RefreshPacingState {
  const safeCount =
    typeof refreshCount === "number" && Number.isFinite(refreshCount)
      ? Math.max(0, Math.floor(refreshCount))
      : 0;
  const remaining = Math.max(0, MAX_REFRESHES_PER_VIBE - safeCount);

  if (remaining === 0) {
    return {
      canRefresh: false,
      remaining: 0,
      stage: "paused",
      buttonLabel: "12 Picks Explored",
      nudgeMessage:
        "You've explored 12 tailored picks for this vibe. Endless refreshing makes choosing harder, so compare your sets below, let Luma pick one for you, or tweak your vibe for a fresh direction.",
    };
  }

  if (remaining === 1) {
    return {
      canRefresh: true,
      remaining: 1,
      stage: "last_call",
      buttonLabel: "1 Fresh Set Left",
      nudgeMessage:
        "One fresh set left for this vibe. Preview a trailer or save favorites as you go.",
    };
  }

  return {
    canRefresh: true,
    remaining,
    stage: "open",
    buttonLabel: "Refresh All 3",
    nudgeMessage: null,
  };
}
