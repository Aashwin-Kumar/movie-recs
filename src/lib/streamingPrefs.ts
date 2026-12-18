import type { MovieRecord, WatchProvider } from "../types/movie.ts";

export interface RegionOption {
  code: string;
  label: string;
  short: string;
}

export const SUPPORTED_REGIONS: RegionOption[] = [
  { code: "IN", label: "India", short: "IN" },
  { code: "US", label: "United States", short: "US" },
  { code: "GB", label: "United Kingdom", short: "UK" },
  { code: "CA", label: "Canada", short: "CA" },
  { code: "AU", label: "Australia", short: "AU" },
  { code: "DE", label: "Germany", short: "DE" },
  { code: "FR", label: "France", short: "FR" },
  { code: "JP", label: "Japan", short: "JP" },
  { code: "KR", label: "South Korea", short: "KR" },
];

export interface StreamingAppOption {
  id: string;
  label: string;
  aliases: string[];
}

export const COMMON_STREAMING_APPS: StreamingAppOption[] = [
  { id: "netflix", label: "Netflix", aliases: ["netflix"] },
  {
    id: "prime",
    label: "Prime Video",
    aliases: ["amazon prime video", "prime video", "amazon video"],
  },
  {
    id: "disney",
    label: "Disney+",
    aliases: ["disney plus", "disney+", "jiohotstar", "hotstar"],
  },
  { id: "apple", label: "Apple TV+", aliases: ["apple tv", "apple tv+"] },
  { id: "max", label: "Max", aliases: ["max", "hbo max", "jio cinema"] },
  { id: "hulu", label: "Hulu", aliases: ["hulu"] },
  { id: "mubi", label: "MUBI", aliases: ["mubi"] },
  { id: "sonyliv", label: "SonyLIV", aliases: ["sonyliv", "sony liv"] },
  { id: "zee5", label: "ZEE5", aliases: ["zee5"] },
];

export interface StreamingPreferences {
  region: string;
  subscriptions: string[];
}

const STREAMING_PREFS_KEY = "filmrecommender_streaming_prefs_v1";

export function detectDefaultRegion(): string {
  try {
    if (typeof navigator !== "undefined" && navigator.language) {
      const part = navigator.language.split("-")[1]?.toUpperCase();
      if (part && SUPPORTED_REGIONS.some((r) => r.code === part)) {
        return part;
      }
    }
  } catch {
    // Ignore restricted navigator access
  }
  return "US";
}

export function getRegionDisplayShort(regionCode: string): string {
  const upper = regionCode.toUpperCase();
  return SUPPORTED_REGIONS.find((r) => r.code === upper)?.short ?? upper;
}

export function loadStreamingPrefs(): StreamingPreferences {
  const fallback: StreamingPreferences = {
    region: detectDefaultRegion(),
    subscriptions: [],
  };

  try {
    if (typeof window === "undefined") return fallback;
    const storage = window.localStorage;
    if (!storage) return fallback;
    const raw = storage.getItem(STREAMING_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StreamingPreferences>;
    const validRegion =
      typeof parsed.region === "string" && /^[A-Z]{2}$/.test(parsed.region)
        ? parsed.region
        : fallback.region;
    const validSubs = Array.isArray(parsed.subscriptions)
      ? parsed.subscriptions.filter(
          (id): id is string =>
            typeof id === "string" &&
            COMMON_STREAMING_APPS.some((app) => app.id === id)
        )
      : [];
    return { region: validRegion, subscriptions: validSubs };
  } catch {
    return fallback;
  }
}

export function saveStreamingPrefs(prefs: StreamingPreferences): void {
  try {
    if (typeof window === "undefined") return;
    const storage = window.localStorage;
    if (!storage) return;
    storage.setItem(STREAMING_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-browsing SecurityError
  }
}

function providerMatchesSubscription(
  provider: WatchProvider,
  subscriptions: string[]
): boolean {
  if (subscriptions.length === 0) return false;
  const pName = provider.name.toLowerCase();
  return subscriptions.some((subId) => {
    const app = COMMON_STREAMING_APPS.find((a) => a.id === subId);
    if (!app) return false;
    return app.aliases.some((alias) => pName.includes(alias));
  });
}

export interface StreamingAvailabilitySummary {
  status: "on_your_apps" | "other_apps" | "unavailable";
  matchingProviders: WatchProvider[];
  otherProviders: WatchProvider[];
  displayRegion: string;
  fallbackText: string;
}

/**
 * Evaluates streaming providers for the selected region & subscriptions.
 * Always returns an explicit honest fallback string when provider data is absent
 * so the STREAM ON row never silently collapses or misleads.
 */
export function evaluateStreamingAvailability(
  movie: Pick<MovieRecord, "watchProviders" | "watchLink">,
  regionCode: string,
  subscriptions: string[]
): StreamingAvailabilitySummary {
  const displayRegion = getRegionDisplayShort(regionCode || "US");
  const providers = Array.isArray(movie.watchProviders)
    ? movie.watchProviders.filter((p) => Boolean(p && p.name))
    : [];

  if (providers.length === 0) {
    return {
      status: "unavailable",
      matchingProviders: [],
      otherProviders: [],
      displayRegion,
      fallbackText:
        subscriptions.length > 0
          ? `Not on your apps in ${displayRegion} · Rent/Buy`
          : `Streaming info unavailable in ${displayRegion}`,
    };
  }

  const matchingProviders: WatchProvider[] = [];
  const otherProviders: WatchProvider[] = [];

  for (const p of providers) {
    if (providerMatchesSubscription(p, subscriptions)) {
      matchingProviders.push(p);
    } else {
      otherProviders.push(p);
    }
  }

  if (matchingProviders.length > 0) {
    return {
      status: "on_your_apps",
      matchingProviders,
      otherProviders,
      displayRegion,
      fallbackText: "",
    };
  }

  return {
    status: "other_apps",
    matchingProviders: [],
    otherProviders: providers,
    displayRegion,
    fallbackText:
      subscriptions.length > 0
        ? `Not on your apps · Streams on:`
        : "",
  };
}
