export const DEFAULT_GTM_ID = "GTM-5GBFRHDZ";

const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/i;
const DISABLED_VALUES = new Set(["off", "false", "disabled"]);

export function getGtmContainerId(override?: string): string | null {
  const raw = override ?? process.env.NEXT_PUBLIC_GTM_ID;
  if (raw === undefined) {
    return DEFAULT_GTM_ID;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return DEFAULT_GTM_ID;
  }

  if (DISABLED_VALUES.has(trimmed.toLowerCase())) {
    return null;
  }

  if (GTM_ID_PATTERN.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return null;
}

export function shouldEnableGtm(options: {
  nodeEnv?: string;
  isPreview: boolean;
  gtmId: string | null;
  debug?: boolean;
}): boolean {
  return Boolean(
    options.gtmId &&
      !options.isPreview &&
      (options.nodeEnv === "production" || options.debug)
  );
}

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

export type AnalyticsEventName =
  | "watch_tonight_locked"
  | "seen_loved_calibration"
  | "ai_vibe_search"
  | "ai_vibe_gate_blocked"
  | "ai_feedback_submitted"
  | "recommendation_feedback"
  | "recommendations_generated"
  | "trailer_click"
  | "stream_provider_click"
  | "watchlist_toggle"
  | "more_like_this"
  | "movie_already_watched"
  | "movie_not_interested"
  | "refresh_pacing_reached"
  | "pick_one_for_me"
  | "surprise_me";

export type AnalyticsParams = Record<
  string,
  string | number | boolean | null | undefined
>;

/**
 * Push a structured analytics event to window.dataLayer for GTM consumption.
 * Never throws or logs raw user free-text prompts.
 */
export function trackEvent(
  event: AnalyticsEventName,
  params?: AnalyticsParams
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const payload: Record<string, unknown> = { event };
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          payload[key] = value;
        }
      }
    }

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
  } catch {
    // Analytics must never interrupt UI interaction flows.
  }
}
