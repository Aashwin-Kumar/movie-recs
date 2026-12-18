"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Dices,
  Flame,
  Gem,
  Ghost,
  Globe,
  Heart,
  HeartHandshake,
  HeartPulse,
  Info,
  Laugh,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  Siren,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Swords,
  TrendingUp,
  User,
  Users,
  UsersRound,
  Waves,
  X,
} from "lucide-react";
import type {
  BackdropMovie,
  DiscoveryMode,
  LocalUserState,
  MoodId,
  MoreLikeAnchor,
  OccasionId,
  RecommendationPreferences,
  RecommendationRequest,
  RecommendationResponse,
  RecommendedMovie,
} from "@/types/movie";
import {
  DISCOVERY_OPTIONS,
  FORMAT_OPTIONS,
  LANGUAGE_OPTIONS,
  MOOD_OPTIONS,
  OCCASION_OPTIONS,
  RELEASE_PERIOD_OPTIONS,
  RUNTIME_OPTIONS,
  getDiscoveryById,
  getMoodById,
  getOccasionById,
} from "@/lib/taxonomy";
import { MAX_VIBE_CHARS, validateVibeInput } from "@/lib/inputGate";
import { trackEvent } from "@/lib/analytics";
import { AI_PIPELINE_ERROR_MESSAGE } from "@/lib/aiPipeline";
import {
  buildUserPreferenceHints,
  clearAiFeedback,
  loadAiFeedback,
  upsertAiFeedback,
  type AiFeedbackEntry,
  type AiFeedbackRating,
  type AiMissReason,
  type SpotOnReason,
} from "@/lib/aiFeedback";
import { computeSessionNegativeFeaturesForMiss } from "@/lib/feedbackSignals";
import { getRefreshPacingState } from "@/lib/refreshGuard";
import {
  COMMON_STREAMING_APPS,
  SUPPORTED_REGIONS,
  detectDefaultRegion,
  evaluateStreamingAvailability,
  getRegionDisplayShort,
  loadStreamingPrefs,
  saveStreamingPrefs,
  type StreamingPreferences,
} from "@/lib/streamingPrefs";
import { buildTiebreakerMatchup, formatSafeRuntime } from "@/lib/tiebreaker";
import { getTimeOfDayCopy } from "@/lib/timeContext";
import {
  WATCHING_WITH_OPTIONS,
  occasionToWatchingWith,
  watchingWithToOccasion,
  type WatchingWithMode,
} from "@/lib/vibeMeter";
import {
  EMPTY_USER_STATE,
  addRejectedMovie,
  addWatchedMovie,
  clearList,
  loadUserState,
  recordPositiveInterest,
  removeFromList,
  saveLastPreferences,
  saveUserState,
  toggleWatchlistMovie,
} from "@/lib/storage";
import { FALLBACK_MOVIES } from "@/data/fallbackMovies";
import { extractMovieFeatureKeys, rankRecommendations } from "@/lib/engine";
import { ENGINE_FEATURE_FLAGS } from "@/lib/engineConfig";
import {
  afterLayoutPaint,
  focusWithoutScroll,
  scrollToElement,
} from "@/lib/scrollFocus";
import {
  buildRequestMemoryBundle,
  clearMovieListInDb,
  initMemoryStore,
  recordFeedbackSignal,
  recordInteraction,
  removeMovieFromListInDb,
  saveRetrievalCursor,
  saveSessionSummary,
  subscribeToMemorySync,
} from "@/lib/memoryDb";
import { MovieResultCard } from "./MovieResultCard";
import { HistoryDrawer } from "./HistoryDrawer";
import { ThisOrThatModal } from "./ThisOrThatModal";
import { TicketStubModal } from "./TicketStubModal";
import { TrailerModal } from "./TrailerModal";
import { WelcomeScreen } from "./WelcomeScreen";
import { type LiveMovieSocialStats } from "@/lib/socialProof";
import { CinemaLoader } from "./CinemaLoader";
import { ThemeToggle } from "./ThemeToggle";
import { BrandLogoLockup, BrandLogoMark } from "./BrandLogo";
import { StreamingBrandIcon } from "./StreamingBrandIcon";
import {
  canAccessDiscoveryStep,
  canGenerateRecommendations,
  getFirstIncompleteStep,
  resolveSafeDiscoveryStep,
  type DiscoveryStepNumber,
} from "@/lib/stepValidation";

type FlowStep = "welcome" | 1 | 2 | 3 | "results";

const DEFAULT_PREFS: RecommendationPreferences = {
  mood: "feel-good",
  occasion: "alone",
  discoveryMode: "balanced",
  format: "movies",
  genre: "",
  language: "en",
  runtime: "any",
  releasePeriod: "any",
};

const MOOD_ICONS: Record<MoodId, typeof Laugh> = {
  funny: Laugh,
  "feel-good": Sun,
  "mind-bending": Brain,
  emotional: HeartPulse,
  suspenseful: ShieldAlert,
  action: Flame,
  relaxing: Waves,
  adventurous: Compass,
  horror: Ghost,
  romantic: Heart,
  crime: Siren,
  mystery: Search,
};

// Neo-brutalist folder tab + icon box fills inspired by both references
const MOOD_SWATCH: Record<MoodId, { tab: string; iconBg: string }> = {
  funny: { tab: "nb-swatch-lime", iconBg: "nb-swatch-lime" },
  "feel-good": { tab: "nb-swatch-teal", iconBg: "nb-swatch-teal" },
  "mind-bending": { tab: "nb-swatch-lime", iconBg: "nb-swatch-lime" },
  emotional: { tab: "nb-swatch-pink", iconBg: "nb-swatch-pink" },
  suspenseful: { tab: "nb-swatch-teal", iconBg: "nb-swatch-teal" },
  action: { tab: "nb-swatch-gold", iconBg: "nb-swatch-gold" },
  relaxing: { tab: "nb-swatch-teal", iconBg: "nb-swatch-teal" },
  adventurous: { tab: "nb-swatch-lime", iconBg: "nb-swatch-lime" },
  horror: { tab: "nb-swatch-pink", iconBg: "nb-swatch-pink" },
  romantic: { tab: "nb-swatch-pink", iconBg: "nb-swatch-pink" },
  crime: { tab: "nb-swatch-gold", iconBg: "nb-swatch-gold" },
  mystery: { tab: "nb-swatch-teal", iconBg: "nb-swatch-teal" },
};

const OCCASION_ICONS: Record<OccasionId, typeof User> = {
  alone: User,
  partner: HeartHandshake,
  friends: Users,
  family: UsersRound,
};

const OCCASION_SWATCH: Record<OccasionId, string> = {
  alone: "nb-swatch-teal",
  partner: "nb-swatch-pink",
  friends: "nb-swatch-lime",
  family: "nb-swatch-gold",
};

const DISCOVERY_ICONS: Record<DiscoveryMode, typeof TrendingUp> = {
  popular: TrendingUp,
  balanced: Scale,
  "hidden-gems": Gem,
};

const DISCOVERY_SWATCH: Record<DiscoveryMode, string> = {
  popular: "nb-swatch-gold",
  balanced: "nb-swatch-teal",
  "hidden-gems": "nb-swatch-lime",
};

const WATCHING_WITH_CHIP_META: Record<
  WatchingWithMode,
  { Icon: typeof User; swatch: string }
> = {
  solo: { Icon: User, swatch: "nb-swatch-teal" },
  date: { Icon: HeartHandshake, swatch: "nb-swatch-pink" },
  friends: { Icon: Users, swatch: "nb-swatch-lime" },
  family: { Icon: UsersRound, swatch: "nb-swatch-gold" },
};

interface DiscoveryAppProps {
  initialBackdrops?: BackdropMovie[];
  belowContent?: React.ReactNode;
}

export function DiscoveryApp({
  initialBackdrops = [],
  belowContent,
}: DiscoveryAppProps = {}) {
  const [step, setStep] = useState<FlowStep>("welcome");
  const [prefs, setPrefs] = useState<RecommendationPreferences>(DEFAULT_PREFS);
  const [hasPickedMood, setHasPickedMood] = useState(false);
  const [hasPickedOccasion, setHasPickedOccasion] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [userState, setUserState] = useState<LocalUserState>(EMPTY_USER_STATE);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [results, setResults] = useState<RecommendedMovie[]>([]);
  const [relaxationNotice, setRelaxationNotice] = useState<string | null>(null);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [replacingMovieId, setReplacingMovieId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Cloudflare Workers AI natural-language vibe search state
  const [aiVibePrompt, setAiVibePrompt] = useState("");
  const [aiVibeLoading, setAiVibeLoading] = useState(false);
  const [aiVibeSummary, setAiVibeSummary] = useState<string | null>(null);
  const [aiVibeInputError, setAiVibeInputError] = useState<string | null>(null);
  const [aiVibeApiError, setAiVibeApiError] = useState<string | null>(null);
  const [activeAiPrompt, setActiveAiPrompt] = useState<string | null>(null);
  const [lastAiRequestId, setLastAiRequestId] = useState<string | null>(null);
  const [lastAiFilters, setLastAiFilters] = useState<unknown>(null);

  // Recommendation Feedback loop & Anti-Rabbit-Hole refresh pacing state
  const [feedbackEntries, setFeedbackEntries] = useState<AiFeedbackEntry[]>([]);
  const [slateFeedbackByMovieId, setSlateFeedbackByMovieId] = useState<
    Record<
      number,
      {
        entryId: string;
        rating: AiFeedbackRating;
        spotOnReason?: SpotOnReason;
        missReason?: AiMissReason;
      }
    >
  >({});
  const [vibeRefreshCount, setVibeRefreshCount] = useState(0);
  const [slateHistory, setSlateHistory] = useState<RecommendedMovie[][]>([]);
  const [activeSlateIndex, setActiveSlateIndex] = useState(0);
  const [watchingWith, setWatchingWith] = useState<WatchingWithMode>("solo");
  const [streamingPrefs, setStreamingPrefs] = useState<StreamingPreferences>({
    region: "US",
    subscriptions: [],
  });
  const [regionPopoverOpen, setRegionPopoverOpen] = useState(false);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [ticketStubMovie, setTicketStubMovie] =
    useState<RecommendedMovie | null>(null);
  const [showAllBackups, setShowAllBackups] = useState(false);
  const aiInputRef = useRef<HTMLInputElement | null>(null);
  const aiFormRef = useRef<HTMLFormElement | null>(null);
  const resultsSectionRef = useRef<HTMLElement | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const stepSectionRef = useRef<HTMLElement | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const filtersPanelRef = useRef<HTMLDivElement | null>(null);
  const pendingResultsScrollRef = useRef(false);
  const pendingResultsFocusRef = useRef(false);
  const pendingStepFocusRef = useRef<"step" | "edit_vibe" | "reset" | null>(null);
  const [pulsingMovieId, setPulsingMovieId] = useState<number | null>(null);
  const [swappedMovieId, setSwappedMovieId] = useState<number | null>(null);
  const [listsBumpTick, setListsBumpTick] = useState(0);
  const [lockedInMovieId, setLockedInMovieId] = useState<number | null>(null);
  const [trailerModalData, setTrailerModalData] = useState<{
    movie: RecommendedMovie;
    videoId: string;
  } | null>(null);
  const [thisOrThatOpen, setThisOrThatOpen] = useState(false);
  const [seenCalibrationMovie, setSeenCalibrationMovie] =
    useState<RecommendedMovie | null>(null);
  const [liveSocialStatsById, setLiveSocialStatsById] = useState<
    Record<number, LiveMovieSocialStats>
  >({});

  // Non-destructive "More Like This" tab state (renders in the exact same 3-card location)
  const [activeResultTab, setActiveResultTab] = useState<"main" | "similar">(
    "main"
  );
  const [similarAnchor, setSimilarAnchor] = useState<MoreLikeAnchor | null>(null);
  const [similarMovies, setSimilarMovies] = useState<RecommendedMovie[]>([]);
  const [similarIndex, setSimilarIndex] = useState(0);
  const [similarLoading, setSimilarLoading] = useState(false);
  const similarShownIdsRef = useRef<number[]>([]);
  const similarSeedRef = useRef<number>(0);

  const shownIdsRef = useRef<number[]>([]);
  const aiShownIdsRef = useRef<number[]>([]);
  const aiShownTitlesRef = useRef<string[]>([]);
  const seedRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const swapAbortRef = useRef<AbortController | null>(null);
  const similarAbortRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef<number>(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionIdRef = useRef<string>(`sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const slateIdRef = useRef<number>(0);
  const loggedDisplaysRef = useRef<Set<string>>(new Set());
  const displayedInSlateRef = useRef<Map<number, RecommendedMovie>>(new Map());
  const cardDisplayedAtRef = useRef<Map<number, number>>(new Map());
  const positiveInSlateRef = useRef<Set<number>>(new Set());
  const sessionNegFeaturesRef = useRef<string[]>([]);

  useEffect(() => {
    const loaded = loadUserState();
    setUserState(loaded);
    setFeedbackEntries(loadAiFeedback());
    setStreamingPrefs(loadStreamingPrefs());
    if (loaded.lastPreferences) {
      const savedFormat = loaded.lastPreferences.format as string | undefined;
      const normalizedFormat =
        savedFormat === "anime" || savedFormat === "cartoons"
          ? "animation"
          : savedFormat === "movies" ||
              savedFormat === "animation" ||
              savedFormat === "all"
            ? savedFormat
            : "movies";
      const savedLang = loaded.lastPreferences.language;
      const restoredOccasion = loaded.lastPreferences.occasion ?? "alone";
      setWatchingWith(occasionToWatchingWith(restoredOccasion));
      setPrefs((prev) => ({
        ...prev,
        ...loaded.lastPreferences,
        format: normalizedFormat,
        language: savedLang && savedLang.trim().length > 0 ? savedLang : "en",
        genre: "",
      }));
    }

    if (typeof window !== "undefined") {
      const vibeParam = new URLSearchParams(window.location.search)
        .get("vibe")
        ?.trim()
        .slice(0, MAX_VIBE_CHARS);
      if (vibeParam) {
        setAiVibePrompt(vibeParam);
        setStep(1);
      }
    }

    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void initMemoryStore().then((synced) => {
        setUserState(synced);
      });
      const unsubscribe = subscribeToMemorySync(() => {
        void initMemoryStore().then((synced) => setUserState(synced));
      });
      return unsubscribe;
    }
  }, []);

  // Keep local clock fresh across tab switches & long sessions for time-of-day copy + finish times
  useEffect(() => {
    const refreshClock = () => setClockNow(new Date());
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshClock();
    };
    const intervalId = setInterval(refreshClock, 60_000);
    window.addEventListener("focus", refreshClock);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", refreshClock);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const showToast = useCallback(
    (
      message: string,
      opts?: { durationMs?: number; seenCalibrationFor?: RecommendedMovie | null }
    ) => {
      setToast(message);
      setSeenCalibrationMovie(opts?.seenCalibrationFor ?? null);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        setSeenCalibrationMovie(null);
      }, opts?.durationMs ?? 2600);
    },
    []
  );

  const sendSocialProofSignal = useCallback(
    (tmdbId: number, action: "locked_in" | "saved" | "spot_on" | "missed") => {
      void fetch("/api/social-proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tmdbId,
          action,
          sessionId: sessionIdRef.current,
        }),
      }).catch(() => {
        // Non-blocking community counter telemetry
      });
    },
    []
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (prefs.language !== "en") count++;
    if (prefs.runtime !== "any") count++;
    if (prefs.releasePeriod !== "any") count++;
    return count;
  }, [prefs]);

  const savedIdSet = useMemo(
    () => new Set(userState.watchlist.map((m) => m.id)),
    [userState.watchlist]
  );

  const fetchRecommendations = useCallback(
    async (options: {
      nextPrefs: RecommendationPreferences;
      nextUserState: LocalUserState;
      anchor?: MoreLikeAnchor | null;
      resetShown?: boolean;
      incrementSeed?: boolean;
    }) => {
      const {
        nextPrefs,
        nextUserState,
        anchor = null,
        resetShown = false,
        incrementSeed = false,
      } = options;

      const reqId = ++activeRequestIdRef.current;

      if (resetShown) {
        shownIdsRef.current = [];
        setVibeRefreshCount(0);
        setSlateHistory([]);
        setActiveSlateIndex(0);
      }
      setShowAllBackups(false);
      setThisOrThatOpen(false);
      setTicketStubMovie(null);
      setSlateFeedbackByMovieId({});
      setLastAiRequestId(null);
      setLastAiFilters(null);
      if (incrementSeed) {
        seedRef.current += 1;
      }

      if (abortRef.current) abortRef.current.abort();
      if (aiAbortRef.current) aiAbortRef.current.abort();
      if (swapAbortRef.current) swapAbortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setAiVibeLoading(false);
      setStep("results");
      setActiveResultTab("main");
      setActiveAiPrompt(null);
      setAiVibeApiError(null);
      setLockedInMovieId(null);
      pendingResultsScrollRef.current = true;
      pendingResultsFocusRef.current = true;

      const excludeIds = Array.from(
        new Set([
          ...nextUserState.watched.map((m) => m.id),
          ...nextUserState.rejected.map((m) => m.id),
        ])
      );

      const resolvedRegion = streamingPrefs.region || detectDefaultRegion();

      // Build compact (< 5 KB) v2 memory bundle from IndexedDB (falling back to localStorage)
      const memoryBundle = ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2
        ? await buildRequestMemoryBundle(nextPrefs, nextUserState)
        : null;
      if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
        return;
      }

      const combinedExcludeIds = Array.from(
        new Set([
          ...excludeIds,
          ...(memoryBundle?.hardExcludeIds ?? []),
        ])
      ).slice(0, 500);

      const payload: RecommendationRequest = {
        ...nextPrefs,
        excludeIds: combinedExcludeIds,
        previouslyShownIds: shownIdsRef.current,
        moreLikeMovie: anchor,
        personalInterests: {
          likedGenreIds: nextUserState.likedGenreIds,
          likedMoods: nextUserState.likedMoods,
        },
        seed: seedRef.current,
        region: resolvedRegion,
        exposurePenalties: memoryBundle?.exposurePenalties,
        tasteVector: memoryBundle?.tasteVector,
        noveltyBias: memoryBundle?.noveltyBias,
        sessionNegativeFeatures: sessionNegFeaturesRef.current.slice(-24),
        cursor: memoryBundle?.cursor,
        relatedSeedMovie: memoryBundle?.relatedSeedMovie,
      };

      const persisted = saveLastPreferences(nextUserState, nextPrefs);
      setUserState(persisted);

      try {
        const res = await fetch("/api/recommendations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP_${res.status}`);
        }

        const data = (await res.json()) as RecommendationResponse;
        if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
          return;
        }
        slateIdRef.current += 1;
        displayedInSlateRef.current.clear();
        cardDisplayedAtRef.current.clear();
        positiveInSlateRef.current.clear();

        setResults(data.recommendations);
        trackEvent("recommendations_generated", {
          source: anchor ? "similar" : "3step",
          mood: nextPrefs.mood,
          occasion: nextPrefs.occasion,
          discovery_mode: nextPrefs.discoveryMode,
          format: nextPrefs.format,
          result_count: data.recommendations.length,
          is_refresh: !resetShown,
        });
        if (resetShown) {
          setSlateHistory([data.recommendations]);
          setActiveSlateIndex(0);
        } else {
          setSlateHistory((prev) => {
            const next = [...prev, data.recommendations];
            setActiveSlateIndex(next.length - 1);
            return next;
          });
        }
        setRelaxationNotice(data.relaxationNotice);
        setApiNotice(data.apiNotice);

        const newIds = data.recommendations.map((m) => m.id);
        shownIdsRef.current = Array.from(
          new Set([...shownIdsRef.current, ...newIds])
        ).slice(-60);

        if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
          if (data.nextCursor) {
            void saveRetrievalCursor(nextPrefs, data.nextCursor);
          }
          void saveSessionSummary({
            sessionId: sessionIdRef.current,
            startedAt: Date.now(),
            preferences: nextPrefs,
            displayedMovieIds: shownIdsRef.current,
            positiveMovieIds: Array.from(positiveInSlateRef.current),
            skippedMovieIds: [],
          });
        }
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          reqId !== activeRequestIdRef.current
        ) {
          return;
        }
        const offline = rankRecommendations(FALLBACK_MOVIES, payload);
        if (reqId !== activeRequestIdRef.current) return;
        slateIdRef.current += 1;
        displayedInSlateRef.current.clear();
        cardDisplayedAtRef.current.clear();
        positiveInSlateRef.current.clear();

        setResults(offline.recommendations);
        trackEvent("recommendations_generated", {
          source: "offline_fallback",
          mood: nextPrefs.mood,
          occasion: nextPrefs.occasion,
          discovery_mode: nextPrefs.discoveryMode,
          format: nextPrefs.format,
          result_count: offline.recommendations.length,
          is_refresh: !resetShown,
        });
        if (resetShown) {
          setSlateHistory([offline.recommendations]);
          setActiveSlateIndex(0);
        } else {
          setSlateHistory((prev) => {
            const next = [...prev, offline.recommendations];
            setActiveSlateIndex(next.length - 1);
            return next;
          });
        }
        setRelaxationNotice(offline.relaxationNotice);
        setApiNotice(
          "You appear to be offline or the API timed out. Showing instant local recommendations."
        );
        const newIds = offline.recommendations.map((m) => m.id);
        shownIdsRef.current = Array.from(
          new Set([...shownIdsRef.current, ...newIds])
        ).slice(-60);
      } finally {
        if (reqId === activeRequestIdRef.current && abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [streamingPrefs.region]
  );

  const stepCompletion = useMemo(
    () => ({ hasPickedMood, hasPickedOccasion }),
    [hasPickedMood, hasPickedOccasion]
  );

  // Prevent landing on Step 2 or Step 3 without completing prerequisite steps
  useEffect(() => {
    if (step === 2 || step === 3) {
      const safe = resolveSafeDiscoveryStep(step, stepCompletion);
      if (safe !== step) {
        setStep(safe);
      }
    }
  }, [step, stepCompletion]);

  const navigateToStep = (targetStep: DiscoveryStepNumber) => {
    if (!canAccessDiscoveryStep(targetStep, stepCompletion)) {
      const missing = getFirstIncompleteStep(stepCompletion) ?? 1;
      showToast(
        missing === 1
          ? "Pick a mood in Step 1 first."
          : "Choose who's watching in Step 2 first."
      );
      pendingStepFocusRef.current = "step";
      setStep(missing);
      return;
    }
    pendingStepFocusRef.current = "step";
    setStep(targetStep);
  };

  const handleSelectMood = (mood: MoodId) => {
    // Changing mood resets short-term session drift so prior mood skips never bleed over
    sessionNegFeaturesRef.current = [];
    setPrefs((p) => ({ ...p, mood }));
    setHasPickedMood(true);
    pendingStepFocusRef.current = "step";
    setStep(2);
  };

  const handleSelectOccasion = (occasion: OccasionId) => {
    setPrefs((p) => ({ ...p, occasion }));
    setWatchingWith(occasionToWatchingWith(occasion));
    setHasPickedOccasion(true);
    pendingStepFocusRef.current = "step";
    setStep(3);
  };

  const handleGetPicks = () => {
    if (!canGenerateRecommendations(stepCompletion)) {
      const missing = getFirstIncompleteStep(stepCompletion) ?? 1;
      showToast(
        missing === 1
          ? "Please pick a mood in Step 1 first."
          : "Please choose who's watching in Step 2 first."
      );
      setStep(missing);
      return;
    }
    void fetchRecommendations({
      nextPrefs: prefs,
      nextUserState: userState,
      anchor: null,
      resetShown: true,
      incrementSeed: false,
    });
  };

  const handleSurpriseMe = () => {
    sessionNegFeaturesRef.current = [];
    const randomMood =
      MOOD_OPTIONS[Math.floor(Math.random() * MOOD_OPTIONS.length)].id;
    const randomDiscovery =
      DISCOVERY_OPTIONS[Math.floor(Math.random() * DISCOVERY_OPTIONS.length)].id;
    const surprisePrefs: RecommendationPreferences = {
      ...prefs,
      mood: randomMood,
      discoveryMode: randomDiscovery,
      genre: "",
      language: "en",
      runtime: "any",
      releasePeriod: "any",
    };
    setPrefs(surprisePrefs);
    setHasPickedMood(true);
    setHasPickedOccasion(true);
    trackEvent("surprise_me", {
      mood: randomMood,
      discovery_mode: randomDiscovery,
    });
    void fetchRecommendations({
      nextPrefs: surprisePrefs,
      nextUserState: userState,
      anchor: null,
      resetShown: false,
      incrementSeed: true,
    });
  };

  const handleCardDisplayed = useCallback(
    (movie: RecommendedMovie) => {
      displayedInSlateRef.current.set(movie.id, movie);
      if (!cardDisplayedAtRef.current.has(movie.id)) {
        cardDisplayedAtRef.current.set(movie.id, Date.now());
      }
      const dedupKey = `${slateIdRef.current}:${movie.id}:displayed`;
      if (loggedDisplaysRef.current.has(dedupKey)) return;
      loggedDisplaysRef.current.add(dedupKey);
      if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
        void recordInteraction(movie, "card_displayed", {
          sessionId: sessionIdRef.current,
          mood: prefs.mood,
          occasion: prefs.occasion,
          discoveryMode: prefs.discoveryMode,
          slotRole: movie.slotRole,
        });
      }
    },
    [prefs.discoveryMode, prefs.mood, prefs.occasion]
  );

  const handleCardMeaningfulView = useCallback(
    (movie: RecommendedMovie) => {
      const dedupKey = `${slateIdRef.current}:${movie.id}:meaningful`;
      if (loggedDisplaysRef.current.has(dedupKey)) return;
      loggedDisplaysRef.current.add(dedupKey);
      if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
        void recordInteraction(movie, "card_viewed_meaningful", {
          sessionId: sessionIdRef.current,
          mood: prefs.mood,
          occasion: prefs.occasion,
          discoveryMode: prefs.discoveryMode,
          slotRole: movie.slotRole,
        });
      }
    },
    [prefs.discoveryMode, prefs.mood, prefs.occasion]
  );

  const handleTrailerClick = useCallback(
    (movie: RecommendedMovie) => {
      positiveInSlateRef.current.add(movie.id);
      trackEvent("trailer_click", {
        movie_id: movie.id,
        movie_title: movie.title,
        slot_role: movie.slotRole ?? "primary",
        mode: activeAiPrompt ? "ai" : "3step",
      });
      if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
        void recordInteraction(movie, "trailer_click", {
          sessionId: sessionIdRef.current,
          mood: prefs.mood,
          occasion: prefs.occasion,
          discoveryMode: prefs.discoveryMode,
          slotRole: movie.slotRole,
        });
      }
    },
    [activeAiPrompt, prefs.discoveryMode, prefs.mood, prefs.occasion]
  );

  const handleStreamProviderClick = useCallback(
    (movie: RecommendedMovie) => {
      positiveInSlateRef.current.add(movie.id);
      trackEvent("stream_provider_click", {
        movie_id: movie.id,
        movie_title: movie.title,
        slot_role: movie.slotRole ?? "primary",
        mode: activeAiPrompt ? "ai" : "3step",
      });
      if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
        void recordInteraction(movie, "stream_provider_click", {
          sessionId: sessionIdRef.current,
          mood: prefs.mood,
          occasion: prefs.occasion,
          discoveryMode: prefs.discoveryMode,
          slotRole: movie.slotRole,
        });
      }
    },
    [activeAiPrompt, prefs.discoveryMode, prefs.mood, prefs.occasion]
  );

  /**
   * Swaps ONLY the single card marked Already Watched or Not Interested
   * in the currently active tab ("main" or "similar"), keeping the other 2 picks untouched.
   */
  const replaceSingleCard = useCallback(
    async (
      targetMovie: RecommendedMovie,
      nextUserState: LocalUserState,
      targetTab: "main" | "similar"
    ) => {
      const swapId = ++activeRequestIdRef.current;
      if (swapAbortRef.current) swapAbortRef.current.abort();
      const controller = new AbortController();
      swapAbortRef.current = controller;

      setReplacingMovieId(targetMovie.id);
      const isSimilarTab = targetTab === "similar" && similarAnchor !== null;
      if (isSimilarTab) {
        similarSeedRef.current += 1;
      } else {
        seedRef.current += 1;
      }

      const currentList = isSimilarTab ? similarMovies : results;
      const resolvedRegion = streamingPrefs.region || detectDefaultRegion();

      const memoryBundle =
        !isSimilarTab && ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2
          ? await buildRequestMemoryBundle(prefs, nextUserState)
          : null;
      if (swapId !== activeRequestIdRef.current || controller.signal.aborted) {
        return;
      }

      const otherVisibleIds = currentList
        .filter((m) => m.id !== targetMovie.id)
        .map((m) => m.id);

      const excludeIds = Array.from(
        new Set([
          ...nextUserState.watched.map((m) => m.id),
          ...nextUserState.rejected.map((m) => m.id),
          ...(memoryBundle?.hardExcludeIds ?? []),
          ...otherVisibleIds,
          targetMovie.id,
          ...(isSimilarTab && similarAnchor ? [similarAnchor.id] : []),
        ])
      ).slice(0, 500);

      const payload: RecommendationRequest = {
        ...prefs,
        excludeIds,
        previouslyShownIds: isSimilarTab
          ? similarShownIdsRef.current
          : shownIdsRef.current,
        moreLikeMovie: isSimilarTab ? similarAnchor : null,
        personalInterests: {
          likedGenreIds: nextUserState.likedGenreIds,
          likedMoods: nextUserState.likedMoods,
        },
        seed: isSimilarTab ? similarSeedRef.current : seedRef.current,
        region: resolvedRegion,
        exposurePenalties: memoryBundle?.exposurePenalties,
        tasteVector: memoryBundle?.tasteVector,
        noveltyBias: memoryBundle?.noveltyBias,
        sessionNegativeFeatures: isSimilarTab
          ? []
          : sessionNegFeaturesRef.current.slice(-24),
        cursor: memoryBundle?.cursor,
        relatedSeedMovie: memoryBundle?.relatedSeedMovie,
      };

      const applyReplacement = (candidates: RecommendedMovie[]) => {
        if (swapId !== activeRequestIdRef.current) return;
        const excludedNow = new Set([
          ...nextUserState.watched.map((m) => m.id),
          ...nextUserState.rejected.map((m) => m.id),
        ]);
        const replacement = candidates.find(
          (c) =>
            !otherVisibleIds.includes(c.id) &&
            c.id !== targetMovie.id &&
            !excludedNow.has(c.id)
        );
        const updater = (prev: RecommendedMovie[]) => {
          const withoutTarget = replacement
            ? prev.map((m) =>
                m.id === targetMovie.id
                  ? {
                      ...replacement,
                      role: targetMovie.role,
                      slotRole: targetMovie.slotRole,
                    }
                  : m
              )
            : prev.filter((m) => m.id !== targetMovie.id);

          // Promote next surviving movie to primary if primary was removed with 0 replacement
          if (!replacement && withoutTarget.length > 0 && withoutTarget[0].role !== "primary") {
            return withoutTarget.map((m, i) => ({
              ...m,
              role: i === 0 ? ("primary" as const) : ("alternative" as const),
            }));
          }
          return withoutTarget;
        };

        if (isSimilarTab) {
          if (replacement) {
            similarShownIdsRef.current = Array.from(
              new Set([...similarShownIdsRef.current, replacement.id])
            ).slice(-30);
            setSwappedMovieId(replacement.id);
            setPulsingMovieId(replacement.id);
          }
          setSimilarMovies(updater);
        } else {
          if (replacement) {
            shownIdsRef.current = Array.from(
              new Set([...shownIdsRef.current, replacement.id])
            ).slice(-60);
            setSwappedMovieId(replacement.id);
            setPulsingMovieId(replacement.id);
          }
          setResults(updater);
          setSlateHistory((prevHistory) =>
            prevHistory.map((slate, idx) =>
              idx === activeSlateIndex
                ? updater(slate)
                : slate.filter((m) => m.id !== targetMovie.id)
            )
          );
        }
      };

      try {
        const res = await fetch("/api/recommendations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = (await res.json()) as RecommendationResponse;
        applyReplacement(data.recommendations);
        if (
          swapId === activeRequestIdRef.current &&
          !isSimilarTab &&
          ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2 &&
          data.nextCursor
        ) {
          void saveRetrievalCursor(prefs, data.nextCursor);
        }
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          swapId !== activeRequestIdRef.current
        ) {
          return;
        }
        const offline = rankRecommendations(FALLBACK_MOVIES, payload);
        applyReplacement(offline.recommendations);
      } finally {
        if (swapId === activeRequestIdRef.current) {
          setReplacingMovieId((cur) => (cur === targetMovie.id ? null : cur));
        }
      }
    },
    [activeSlateIndex, prefs, results, similarAnchor, similarMovies, streamingPrefs.region]
  );

  /**
   * Fetches 3 same-vibe picks for the in-place "More Like This" folder tab
   * without touching the user's original 3 picks.
   */
  const fetchSimilarForTab = useCallback(
    async (
      anchor: MoreLikeAnchor,
      nextUserState: LocalUserState,
      resetShown: boolean
    ) => {
      const reqId = ++activeRequestIdRef.current;
      if (similarAbortRef.current) similarAbortRef.current.abort();
      const controller = new AbortController();
      similarAbortRef.current = controller;

      setSimilarAnchor(anchor);
      setActiveResultTab("similar");
      setSimilarLoading(true);
      setThisOrThatOpen(false);
      setTicketStubMovie(null);
      pendingResultsScrollRef.current = true;
      pendingResultsFocusRef.current = true;

      if (resetShown) {
        similarShownIdsRef.current = [];
        similarSeedRef.current = 0;
      } else {
        similarSeedRef.current += 1;
      }

      const resolvedRegion = streamingPrefs.region || detectDefaultRegion();

      const excludeIds = Array.from(
        new Set([
          ...nextUserState.watched.map((m) => m.id),
          ...nextUserState.rejected.map((m) => m.id),
          anchor.id,
        ])
      ).slice(0, 500);

      const payload: RecommendationRequest = {
        ...prefs,
        excludeIds,
        previouslyShownIds: similarShownIdsRef.current,
        moreLikeMovie: anchor,
        seed: similarSeedRef.current,
        region: resolvedRegion,
      };

      try {
        const res = await fetch("/api/recommendations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = (await res.json()) as RecommendationResponse;
        if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
          return;
        }
        setSimilarMovies(data.recommendations);
        setSimilarIndex(0);
        cardDisplayedAtRef.current.clear();
        similarShownIdsRef.current = Array.from(
          new Set([
            ...similarShownIdsRef.current,
            ...data.recommendations.map((m) => m.id),
          ])
        ).slice(-30);
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          reqId !== activeRequestIdRef.current
        ) {
          return;
        }
        const offline = rankRecommendations(FALLBACK_MOVIES, payload);
        setSimilarMovies(offline.recommendations);
        setSimilarIndex(0);
      } finally {
        if (reqId === activeRequestIdRef.current && similarAbortRef.current === controller) {
          setSimilarLoading(false);
        }
      }
    },
    [prefs, streamingPrefs.region]
  );

  const handleFindAnother = () => {
    if (activeResultTab === "similar" && similarAnchor) {
      // Cycle 1-by-1 through the buffered similar picks first (zero extra API calls!),
      // then fetch the next batch once exhausted.
      if (similarIndex + 1 < similarMovies.length) {
        setSimilarIndex((i) => i + 1);
      } else {
        void fetchSimilarForTab(similarAnchor, userState, false);
      }
      return;
    }

    // Log refresh_skip ONLY for cards actually displayed without positive engagement
    const skippedMovies: RecommendedMovie[] = [];
    for (const [id, movie] of displayedInSlateRef.current.entries()) {
      if (!positiveInSlateRef.current.has(id)) {
        skippedMovies.push(movie);
        if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
          void recordInteraction(movie, "refresh_skip", {
            sessionId: sessionIdRef.current,
            mood: prefs.mood,
            occasion: prefs.occasion,
            discoveryMode: prefs.discoveryMode,
            slotRole: movie.slotRole,
          });
        }
      }
    }

    // Current-session negative drift: record shared traits of skipped cards temporarily
    if (skippedMovies.length >= 2) {
      const featureCounts = new Map<string, number>();
      for (const m of skippedMovies) {
        for (const key of extractMovieFeatureKeys(m)) {
          featureCounts.set(key, (featureCounts.get(key) ?? 0) + 1);
        }
      }
      const shared = Array.from(featureCounts.entries())
        .filter(([, count]) => count >= 2)
        .map(([key]) => key);
      if (shared.length > 0) {
        sessionNegFeaturesRef.current = Array.from(
          new Set([...sessionNegFeaturesRef.current, ...shared])
        ).slice(-18);
      }
    }

    const pacing = getRefreshPacingState(vibeRefreshCount);
    if (!pacing.canRefresh) {
      trackEvent("refresh_pacing_reached", {
        mode: activeAiPrompt ? "ai" : "3step",
        sets_explored: slateHistory.length,
      });
      showToast(
        "Compare your explored sets below or tap Pick One For Me to break the tie."
      );
      return;
    }

    const nextRefreshCount = vibeRefreshCount + 1;
    setVibeRefreshCount(nextRefreshCount);

    if (activeAiPrompt) {
      void handleAiVibeSubmit(activeAiPrompt, {
        isRefresh: true,
      });
      return;
    }

    void fetchRecommendations({
      nextPrefs: prefs,
      nextUserState: userState,
      anchor: null,
      resetShown: false,
      incrementSeed: true,
    });
  };

  const handleCardFeedback = (
    movie: RecommendedMovie,
    rating: AiFeedbackRating,
    detail?: { spotOnReason?: SpotOnReason; missReason?: AiMissReason }
  ) => {
    const existing = slateFeedbackByMovieId[movie.id];
    const isInitialRating = !existing || existing.rating !== rating;
    const spotOnReason =
      rating === "spot_on"
        ? (detail?.spotOnReason ??
          (existing?.rating === "spot_on" ? existing.spotOnReason : undefined))
        : undefined;
    const missReason =
      rating === "missed"
        ? (detail?.missReason ??
          (existing?.rating === "missed" ? existing.missReason : undefined))
        : undefined;

    const mode: "3step" | "ai_vibe" | "similar" = isSimilarView
      ? "similar"
      : activeAiPrompt
      ? "ai_vibe"
      : "3step";

    const displayedAt = cardDisplayedAtRef.current.get(movie.id);
    const timeToFeedbackMs =
      typeof displayedAt === "number"
        ? Math.max(0, Date.now() - displayedAt)
        : undefined;

    const slateMovies = activeMovies.length > 0 ? activeMovies : [movie];
    const payload = {
      prompt: activeAiPrompt ?? "",
      rating,
      spotOnReason,
      missReason,
      mode,
      mood: prefs.mood,
      occasion: prefs.occasion,
      discoveryMode: prefs.discoveryMode,
      primaryMovieId: movie.id,
      timeToFeedbackMs,
      movieIds: slateMovies.map((m) => m.id),
      movieTitles: slateMovies.map((m) => m.title),
      genres: Array.from(new Set(slateMovies.flatMap((m) => m.genres))).slice(
        0,
        6
      ),
    };

    const { entries, entry } = upsertAiFeedback(payload, existing?.entryId);
    setFeedbackEntries(entries);
    setSlateFeedbackByMovieId((prev) => ({
      ...prev,
      [movie.id]: {
        entryId: entry.id,
        rating,
        spotOnReason,
        missReason,
      },
    }));

    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordFeedbackSignal(movie, {
        rating,
        isInitialRating,
        spotOnReason,
        missReason,
        sessionId: sessionIdRef.current,
        mood: prefs.mood,
        occasion: prefs.occasion,
        discoveryMode: prefs.discoveryMode,
        slotRole: movie.slotRole,
      });
    }

    if (rating === "spot_on") {
      positiveInSlateRef.current.add(movie.id);
      if (isInitialRating) {
        const updated = recordPositiveInterest(userState, movie, prefs.mood);
        setUserState(updated);
      }
    } else if (missReason && missReason !== "already_seen") {
      const negFeatures = computeSessionNegativeFeaturesForMiss(
        movie,
        missReason,
        prefs.mood
      );
      if (negFeatures.length > 0) {
        sessionNegFeaturesRef.current = Array.from(
          new Set([...sessionNegFeaturesRef.current, ...negFeatures])
        ).slice(-18);
      }
    }

    trackEvent("recommendation_feedback", {
      mode,
      rating,
      spot_on_reason: spotOnReason ?? "none",
      miss_reason: missReason ?? "none",
      movie_id: movie.id,
      slot_role: movie.slotRole ?? "primary",
      mood: prefs.mood,
      discovery_mode: prefs.discoveryMode,
      is_follow_up: !isInitialRating,
    });

    if (activeAiPrompt !== null) {
      trackEvent("ai_feedback_submitted", {
        rating,
        spot_on_reason: spotOnReason ?? "none",
        miss_reason: missReason ?? "none",
        result_count: slateMovies.length,
      });
    }

    // Fire-and-forget structured telemetry to /api/ai-feedback
    void fetch("/api/ai-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        slotRole: movie.slotRole ?? "primary",
        scoreTrace: movie.scoreTrace ?? null,
        filters: activeAiPrompt ? lastAiFilters : null,
        requestId: activeAiPrompt ? lastAiRequestId : null,
      }),
    }).catch(() => {
      // Non-blocking telemetry
    });

    if (isInitialRating) {
      sendSocialProofSignal(movie.id, rating === "spot_on" ? "spot_on" : "missed");
    }

    if (rating === "missed" && missReason === "already_seen") {
      handleWatched(movie);
      return;
    }

    if (detail?.spotOnReason) {
      showToast("Taste note saved. Future picks will adapt.");
    } else if (detail?.missReason) {
      showToast("Got it. Feedback logged to tune future picks.");
    } else if (rating === "spot_on" && isInitialRating) {
      showToast("Great match! Tell us what worked or keep browsing.");
    }
  };

  const handleSwapOnMiss = (movie: RecommendedMovie) => {
    if (activeAiPrompt !== null && !isSimilarView) {
      const pacing = getRefreshPacingState(vibeRefreshCount);
      if (!pacing.canRefresh) {
        showToast(
          "Refresh limit reached for this vibe. Compare A vs B or tweak your vibe."
        );
        return;
      }
      setVibeRefreshCount((c) => c + 1);
      void handleAiVibeSubmit(activeAiPrompt, { isRefresh: true });
      return;
    }
    showToast(`Swapping "${movie.title}" using your feedback.`);
    void replaceSingleCard(movie, userState, activeResultTab);
  };

  const handlePickOneForMe = () => {
    const pool =
      slateHistory.length > 0
        ? slateHistory.flat()
        : activeMovies;
    if (pool.length === 0) return;

    const pick = pool[Math.floor(Math.random() * pool.length)];
    trackEvent("pick_one_for_me", {
      pool_size: pool.length,
      movie_id: pick.id,
      movie_title: pick.title,
    });
    // Switch to the set containing the chosen movie so the user can watch its trailer immediately
    const setIdx = slateHistory.findIndex((s) => s.some((m) => m.id === pick.id));
    if (setIdx >= 0) {
      setActiveSlateIndex(setIdx);
      setResults(slateHistory[setIdx]);
    }
    afterLayoutPaint(() =>
      scrollToElement(resultsSectionRef.current, { align: "top", offsetPx: 20 })
    );
    showToast(`Picked "${pick.title}" (${pick.releaseYear}) for tonight!`);
  };

  const handlePreviewTrailer = useCallback(
    (movie: RecommendedMovie, videoId: string) => {
      handleTrailerClick(movie);
      setTrailerModalData({ movie, videoId });
    },
    [handleTrailerClick]
  );

  const handleWatched = (movie: RecommendedMovie) => {
    positiveInSlateRef.current.add(movie.id);
    trackEvent("movie_already_watched", {
      movie_id: movie.id,
      movie_title: movie.title,
    });
    const updated = addWatchedMovie(userState, movie);
    setUserState(updated);
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordInteraction(movie, "already_watched", {
        sessionId: sessionIdRef.current,
        mood: prefs.mood,
        occasion: prefs.occasion,
        discoveryMode: prefs.discoveryMode,
        slotRole: movie.slotRole,
      });
    }
    showToast(`Swapped "${movie.title}" as seen. Did you enjoy it?`, {
      durationMs: 4600,
      seenCalibrationFor: movie,
    });
    void replaceSingleCard(movie, updated, activeResultTab);
  };

  const handleSeenLovedCalibration = (movie: RecommendedMovie) => {
    const updated = recordPositiveInterest(userState, movie, prefs.mood);
    setUserState(updated);
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordFeedbackSignal(movie, {
        rating: "spot_on",
        isInitialRating: true,
        spotOnReason: "love_genre_era",
        sessionId: sessionIdRef.current,
        mood: prefs.mood,
        occasion: prefs.occasion,
        discoveryMode: prefs.discoveryMode,
        slotRole: movie.slotRole,
      });
    }
    trackEvent("seen_loved_calibration", {
      movie_id: movie.id,
      movie_title: movie.title,
    });
    showToast("Noted — we'll suggest more movies like this.");
  };

  const handleNotInterested = (movie: RecommendedMovie) => {
    trackEvent("movie_not_interested", {
      movie_id: movie.id,
      movie_title: movie.title,
    });
    const updated = addRejectedMovie(userState, movie);
    setUserState(updated);
    // Immediate session drift against rejected movie's distinguishing traits
    sessionNegFeaturesRef.current = Array.from(
      new Set([...sessionNegFeaturesRef.current, ...extractMovieFeatureKeys(movie)])
    ).slice(-18);

    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordInteraction(movie, "not_interested", {
        sessionId: sessionIdRef.current,
        mood: prefs.mood,
        occasion: prefs.occasion,
        discoveryMode: prefs.discoveryMode,
        slotRole: movie.slotRole,
      });
    }
    showToast(`Hid "${movie.title}". Swapping this pick.`);
    void replaceSingleCard(movie, updated, activeResultTab);
  };

  const handleMoreLikeThis = (movie: RecommendedMovie) => {
    positiveInSlateRef.current.add(movie.id);
    trackEvent("more_like_this", {
      movie_id: movie.id,
      movie_title: movie.title,
    });
    const updated = recordPositiveInterest(userState, movie, prefs.mood);
    setUserState(updated);
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordInteraction(movie, "more_like_this", {
        sessionId: sessionIdRef.current,
        mood: prefs.mood,
        occasion: prefs.occasion,
        discoveryMode: prefs.discoveryMode,
        slotRole: movie.slotRole,
      });
    }
    const anchor: MoreLikeAnchor = {
      id: movie.id,
      title: movie.title,
      genreIds: movie.genreIds,
      genres: movie.genres,
      language: movie.language,
      releaseYear: movie.releaseYear,
      moods: movie.moods,
    };
    void fetchSimilarForTab(anchor, updated, true);
  };

  const handleToggleSave = (movie: RecommendedMovie) => {
    const wasSaved = savedIdSet.has(movie.id);
    trackEvent("watchlist_toggle", {
      action: wasSaved ? "remove" : "add",
      movie_id: movie.id,
      movie_title: movie.title,
    });
    if (!wasSaved) {
      positiveInSlateRef.current.add(movie.id);
      setListsBumpTick((t) => t + 1);
      sendSocialProofSignal(movie.id, "saved");
    }
    const updated = toggleWatchlistMovie(userState, movie, prefs.mood);
    setUserState(updated);
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void recordInteraction(
        movie,
        wasSaved ? "watchlist_remove" : "watchlist_add",
        {
          sessionId: sessionIdRef.current,
          mood: prefs.mood,
          occasion: prefs.occasion,
          discoveryMode: prefs.discoveryMode,
          slotRole: movie.slotRole,
        }
      );
    }
    showToast(
      wasSaved
        ? `Removed "${movie.title}" from Watchlist`
        : `Saved "${movie.title}" to Watchlist`
    );
  };

  const handleRemoveSaved = (
    list: "watchlist" | "watched" | "rejected",
    id: number
  ) => {
    setUserState((prev) => removeFromList(prev, list, id));
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void removeMovieFromListInDb(list, id);
    }
  };

  const handleClearList = (list: "watchlist" | "watched" | "rejected") => {
    setUserState((prev) => clearList(prev, list));
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void clearMovieListInDb(list);
    }
    showToast(`Cleared your ${list} list`);
  };

  const resetOptionalFilters = () => {
    const cleared: RecommendationPreferences = {
      ...prefs,
      genre: "",
      language: "en",
      runtime: "any",
      releasePeriod: "any",
    };
    setPrefs(cleared);
    if (step === "results") {
      void fetchRecommendations({
        nextPrefs: cleared,
        nextUserState: userState,
        anchor: null,
        resetShown: true,
        incrementSeed: true,
      });
    }
  };

  const handleAiVibeSubmit = async (
    overridePrompt?: string,
    opts?: { isRefresh?: boolean }
  ) => {
    const rawInput = overridePrompt ?? aiVibePrompt;
    if (overridePrompt !== undefined) setAiVibePrompt(overridePrompt);

    // Phase 3: Zero-token frontend input gate (blocks all network calls on invalid input)
    const gate = validateVibeInput(rawInput);
    if (!gate.ok) {
      trackEvent("ai_vibe_gate_blocked", {
        code: gate.code,
        prompt_length: rawInput.trim().length,
      });
      setAiVibeInputError(gate.message);
      return;
    }
    setAiVibeInputError(null);
    setAiVibeApiError(null);

    // Cancel any older in-flight requests so rapid double-clicks can never overwrite newer results
    const reqId = ++activeRequestIdRef.current;
    if (aiAbortRef.current) aiAbortRef.current.abort();
    if (abortRef.current) abortRef.current.abort();
    if (swapAbortRef.current) swapAbortRef.current.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    const isFreshQuery = !opts?.isRefresh;
    if (isFreshQuery) {
      if (gate.normalized !== activeAiPrompt) {
        aiShownIdsRef.current = [];
        aiShownTitlesRef.current = [];
      }
      shownIdsRef.current = [];
      setVibeRefreshCount(0);
      setSlateHistory([]);
      setActiveSlateIndex(0);
      setSimilarAnchor(null);
      setSimilarMovies([]);
      setSimilarIndex(0);
    }
    setShowAllBackups(false);
    setThisOrThatOpen(false);
    setTicketStubMovie(null);
    setSlateFeedbackByMovieId({});
    setActiveAiPrompt(gate.normalized);

    const resolvedRegion = streamingPrefs.region || detectDefaultRegion();

    const excludeTmdbIds = Array.from(
      new Set([
        ...userState.watched.map((m) => m.id),
        ...userState.rejected.map((m) => m.id),
        ...(opts?.isRefresh ? aiShownIdsRef.current : []),
        ...(opts?.isRefresh ? results.map((m) => m.id) : []),
      ])
    ).slice(0, 200);

    const excludeTitles = opts?.isRefresh
      ? Array.from(
          new Set([
            ...aiShownTitlesRef.current,
            ...results.map((m) => `${m.title} (${m.releaseYear})`),
          ])
        ).slice(-24)
      : [];

    setAiVibeLoading(true);
    setLoading(true);
    setStep("results");
    setActiveResultTab("main");
    setRelaxationNotice(null);
    setApiNotice(null);
    setLockedInMovieId(null);
    pendingResultsScrollRef.current = true;
    pendingResultsFocusRef.current = true;

    const startedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    try {
      const memoryBundle = ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2
        ? await buildRequestMemoryBundle(prefs, userState)
        : null;
      if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
        return;
      }
      const preferenceHints = buildUserPreferenceHints(feedbackEntries, {
        noveltyBias: memoryBundle?.noveltyBias,
        tasteVector: memoryBundle?.tasteVector,
      });

      const res = await fetch("/api/ai-vibe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: gate.normalized,
          excludeTmdbIds,
          excludeTitles,
          preferenceHints,
          region: resolvedRegion,
          watchingWith,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        requestId?: string;
        filters?: unknown;
        vibe_summary?: string;
        summary?: string;
        recommendations?: RecommendedMovie[];
        relaxation_notice?: string | null;
        error?: string;
      } | null;

      if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
        return;
      }

      if (!res.ok || !data?.recommendations || data.recommendations.length === 0) {
        trackEvent("ai_vibe_search", {
          status: "error",
          http_status: res.status,
          is_refresh: Boolean(opts?.isRefresh),
          latency_ms: Math.round(
            (typeof performance !== "undefined" ? performance.now() : Date.now()) -
              startedAt
          ),
          prompt_length: gate.normalized.length,
        });
        setResults([]);
        setAiVibeSummary(null);
        setRelaxationNotice(null);
        setAiVibeApiError(data?.error || AI_PIPELINE_ERROR_MESSAGE);
        return;
      }

      cardDisplayedAtRef.current.clear();
      setResults(data.recommendations);
      trackEvent("ai_vibe_search", {
        status: "success",
        is_refresh: Boolean(opts?.isRefresh),
        latency_ms: Math.round(
          (typeof performance !== "undefined" ? performance.now() : Date.now()) -
            startedAt
        ),
        result_count: data.recommendations.length,
        has_relaxation: Boolean(data.relaxation_notice),
        prompt_length: gate.normalized.length,
      });
      setLastAiRequestId(data.requestId ?? null);
      setLastAiFilters(data.filters ?? null);
      if (opts?.isRefresh) {
        setSlateHistory((prev) => {
          const next = [...prev, data.recommendations!];
          setActiveSlateIndex(next.length - 1);
          return next;
        });
      } else {
        setSlateHistory([data.recommendations]);
        setActiveSlateIndex(0);
      }
      setAiVibeSummary(data.vibe_summary ?? data.summary ?? null);
      setRelaxationNotice(data.relaxation_notice ?? null);
      setAiVibeApiError(null);
      aiShownIdsRef.current = Array.from(
        new Set([...aiShownIdsRef.current, ...data.recommendations.map((m) => m.id)])
      ).slice(-60);
      aiShownTitlesRef.current = Array.from(
        new Set([
          ...aiShownTitlesRef.current,
          ...data.recommendations.map((m) => `${m.title} (${m.releaseYear})`),
        ])
      ).slice(-24);
      shownIdsRef.current = Array.from(
        new Set([...shownIdsRef.current, ...data.recommendations.map((m) => m.id)])
      ).slice(-40);
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        reqId !== activeRequestIdRef.current
      ) {
        return;
      }
      trackEvent("ai_vibe_search", {
        status: "network_error",
        is_refresh: Boolean(opts?.isRefresh),
        latency_ms: Math.round(
          (typeof performance !== "undefined" ? performance.now() : Date.now()) -
            startedAt
        ),
        prompt_length: gate.normalized.length,
      });
      setResults([]);
      setAiVibeSummary(null);
      setAiVibeApiError(AI_PIPELINE_ERROR_MESSAGE);
    } finally {
      if (reqId === activeRequestIdRef.current && aiAbortRef.current === controller) {
        setAiVibeLoading(false);
        setLoading(false);
      }
    }
  };

  const handleResetAllSettings = () => {
    activeRequestIdRef.current += 1;
    if (abortRef.current) abortRef.current.abort();
    if (aiAbortRef.current) aiAbortRef.current.abort();
    if (swapAbortRef.current) swapAbortRef.current.abort();
    if (similarAbortRef.current) similarAbortRef.current.abort();

    setPrefs(DEFAULT_PREFS);
    setWatchingWith("solo");
    setHasPickedMood(false);
    setHasPickedOccasion(false);
    setAiVibePrompt("");
    setAiVibeSummary(null);
    setAiVibeInputError(null);
    setAiVibeApiError(null);
    setActiveAiPrompt(null);
    setLastAiRequestId(null);
    setLastAiFilters(null);
    setSlateFeedbackByMovieId({});
    setVibeRefreshCount(0);
    setSlateHistory([]);
    setActiveSlateIndex(0);
    setShowAllBackups(false);
    setShowFilters(false);
    setSimilarAnchor(null);
    setSimilarMovies([]);
    setSimilarIndex(0);
    setActiveResultTab("main");
    setResults([]);
    setLockedInMovieId(null);
    setTicketStubMovie(null);
    setTrailerModalData(null);
    setThisOrThatOpen(false);
    setSeenCalibrationMovie(null);
    setRelaxationNotice(null);
    setApiNotice(null);
    shownIdsRef.current = [];
    aiShownIdsRef.current = [];
    aiShownTitlesRef.current = [];
    seedRef.current = 0;
    sessionNegFeaturesRef.current = [];

    const clearedPrefsState: LocalUserState = {
      ...userState,
      lastPreferences: undefined,
    };
    saveUserState(clearedPrefsState);
    setUserState(clearedPrefsState);
    pendingStepFocusRef.current = "reset";
    setStep(1);
    showToast("All settings reset. Pick fresh preferences.");
  };

  const hasCustomSettings =
    hasPickedMood ||
    hasPickedOccasion ||
    activeFilterCount > 0 ||
    (prefs.format ?? "movies") !== "movies" ||
    prefs.discoveryMode !== "balanced";

  const totalSavedItems =
    userState.watchlist.length +
    userState.watched.length +
    userState.rejected.length;

  const selectedMood = getMoodById(prefs.mood);
  const selectedOccasion = getOccasionById(prefs.occasion);
  const selectedDiscovery = getDiscoveryById(prefs.discoveryMode);
  const isSimilarView = activeResultTab === "similar" && similarAnchor !== null;
  const activeSpotlightSimilar =
    isSimilarView && similarMovies.length > 0
      ? {
          ...(similarMovies[similarIndex] ?? similarMovies[0]),
          role: "primary" as const,
        }
      : null;
  const activeMovies = isSimilarView
    ? activeSpotlightSimilar
      ? [activeSpotlightSimilar]
      : []
    : results;

  const excludedIdSet = useMemo(
    () =>
      new Set([
        ...userState.watched.map((m) => m.id),
        ...userState.rejected.map((m) => m.id),
      ]),
    [userState.watched, userState.rejected]
  );

  const sessionTiebreakerPool = useMemo(
    () => (slateHistory.length > 0 ? slateHistory.flat() : activeMovies),
    [activeMovies, slateHistory]
  );

  const tiebreakerPreview = useMemo(
    () =>
      buildTiebreakerMatchup({
        activeMovie: activeMovies[0] ?? null,
        activeSet: activeMovies,
        sessionPool: sessionTiebreakerPool,
        excludedIds: excludedIdSet,
      }),
    [activeMovies, excludedIdSet, sessionTiebreakerPool]
  );

  const timeCopy = useMemo(() => getTimeOfDayCopy(clockNow), [clockNow]);

  const memoryHiddenCount =
    userState.watched.length + userState.rejected.length;

  const handleClearFeedbackMemory = () => {
    let next = clearList(userState, "watched");
    next = clearList(next, "rejected");
    setUserState(next);
    clearAiFeedback();
    setFeedbackEntries([]);
    sessionNegFeaturesRef.current = [];
    if (ENGINE_FEATURE_FLAGS.ENABLE_MEMORY_V2) {
      void clearMovieListInDb("watched");
      void clearMovieListInDb("rejected");
    }
    showToast("Cleared your seen & skipped memory.");
  };

  const handleUpdateStreamingPrefs = (next: StreamingPreferences) => {
    setStreamingPrefs(next);
    saveStreamingPrefs(next);
  };

  const handleLockInTonight = (movie: RecommendedMovie) => {
    const unlocking = lockedInMovieId === movie.id;
    if (unlocking) {
      setLockedInMovieId(null);
      setTicketStubMovie(null);
      showToast("Selection cleared.");
      return;
    }

    setLockedInMovieId(movie.id);
    positiveInSlateRef.current.add(movie.id);
    const updated = recordPositiveInterest(userState, movie, prefs.mood);
    setUserState(updated);

    if (slateFeedbackByMovieId[movie.id]?.rating !== "spot_on") {
      handleCardFeedback(movie, "spot_on", {
        spotOnReason: "watching_tonight",
      });
    }
    sendSocialProofSignal(movie.id, "locked_in");

    trackEvent("watch_tonight_locked", {
      movie_id: movie.id,
      movie_title: movie.title,
      slot_role: movie.slotRole ?? "primary",
    });
    showToast(`${timeCopy.lockedLabel}: "${movie.title}"!`);
  };

  const handleOpenTicketStub = (movie: RecommendedMovie) => {
    if (lockedInMovieId !== movie.id) {
      handleLockInTonight(movie);
    }
    setTicketStubMovie(movie);
  };

  const handlePickAgainFromStub = (movie: RecommendedMovie) => {
    if (lockedInMovieId === movie.id) {
      setLockedInMovieId(null);
    }
    setTicketStubMovie(null);
  };

  const handlePromoteBackup = (backup: RecommendedMovie) => {
    const others = results.filter((m) => m.id !== backup.id);
    const promoted: RecommendedMovie[] = [
      { ...backup, role: "primary" as const },
      ...others.map((m) => ({ ...m, role: "alternative" as const })),
    ];
    setResults(promoted);
    setSlateHistory((prev) =>
      prev.map((s, idx) => (idx === activeSlateIndex ? promoted : s))
    );
    setPulsingMovieId(backup.id);
    setLockedInMovieId(null);
    afterLayoutPaint(() =>
      scrollToElement(resultsSectionRef.current, { align: "top", offsetPx: 20 })
    );
  };

  const handleThisOrThatWinner = (winner: RecommendedMovie) => {
    setThisOrThatOpen(false);
    setActiveResultTab("main");

    // Promote winner to #1 MATCH slot in current view without resurrecting excluded/seen picks
    const mergedPool = [...results, ...sessionTiebreakerPool];
    const seenIds = new Set<number>([winner.id]);
    const backups: RecommendedMovie[] = [];
    for (const candidate of mergedPool) {
      if (seenIds.has(candidate.id) || excludedIdSet.has(candidate.id)) continue;
      seenIds.add(candidate.id);
      backups.push({ ...candidate, role: "alternative" as const });
      if (backups.length >= 2) break;
    }

    const promoted: RecommendedMovie[] = [
      { ...winner, role: "primary" as const },
      ...backups,
    ];
    setResults(promoted);
    setSlateHistory((prev) =>
      prev.map((s, idx) => (idx === activeSlateIndex ? promoted : s))
    );
    setPulsingMovieId(winner.id);
    handleLockInTonight(winner);
    setTicketStubMovie(winner);
    afterLayoutPaint(() =>
      scrollToElement(resultsSectionRef.current, { align: "top", offsetPx: 20 })
    );
  };
  const activeLoading = isSimilarView ? similarLoading : loading;

  // Fetch non-fabricated progressive live community stats for visible cards
  useEffect(() => {
    if (activeLoading || step !== "results" || activeMovies.length === 0) return;
    const controller = new AbortController();
    const ids = activeMovies.map((m) => m.id).slice(0, 6);
    void fetch(`/api/social-proof?ids=${ids.join(",")}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: { stats?: Record<number, LiveMovieSocialStats> } | null
        ) => {
          if (data?.stats) {
            setLiveSocialStatsById((prev) => ({ ...prev, ...data.stats }));
          }
        }
      )
      .catch(() => {
        // Silent fallback to verifiable TMDB audience signals
      });
    return () => controller.abort();
  }, [activeLoading, activeMovies, step]);

  // Scroll results section cleanly into view once mounted for generation/refresh
  useEffect(() => {
    if (step !== "results" || !pendingResultsScrollRef.current) return;
    pendingResultsScrollRef.current = false;
    return afterLayoutPaint(() => {
      scrollToElement(resultsSectionRef.current, { align: "top", offsetPx: 20 });
    });
  }, [step, activeLoading]);

  // Post-load results focus, framing & pulse (never runs on initial mount)
  useEffect(() => {
    if (activeLoading || step !== "results" || activeMovies.length === 0) return;
    if (!pendingResultsFocusRef.current) return;
    pendingResultsFocusRef.current = false;
    setPulsingMovieId(activeMovies[0].id);
    return afterLayoutPaint(() => {
      scrollToElement(resultsSectionRef.current, { align: "top", offsetPx: 20 });
      focusWithoutScroll(resultsHeadingRef.current);
    });
  }, [activeLoading, activeMovies, step]);

  useEffect(() => {
    if (pulsingMovieId === null) return;
    const timer = setTimeout(() => setPulsingMovieId(null), 650);
    return () => clearTimeout(timer);
  }, [pulsingMovieId]);

  useEffect(() => {
    if (swappedMovieId === null) return;
    const timer = setTimeout(() => setSwappedMovieId(null), 700);
    return () => clearTimeout(timer);
  }, [swappedMovieId]);

  // Step transition / Edit Vibe / Reset focus & smooth scroll (never runs on initial mount)
  useEffect(() => {
    const reason = pendingStepFocusRef.current;
    if (!reason || step === "results" || step === "welcome") return;
    pendingStepFocusRef.current = null;
    return afterLayoutPaint(() => {
      if (reason === "edit_vibe") {
        scrollToElement(aiFormRef.current ?? stepSectionRef.current, {
          align: "top",
          offsetPx: 24,
        });
        const input = aiInputRef.current;
        if (input) {
          focusWithoutScroll(input);
          const len = input.value.length;
          try {
            input.setSelectionRange(len, len);
          } catch {
            // Non-text inputs ignore setSelectionRange
          }
        }
      } else {
        scrollToElement(stepSectionRef.current, { align: "top", offsetPx: 24 });
        focusWithoutScroll(stepHeadingRef.current);
      }
    });
  }, [step]);

  const renderHeader = (onDark: boolean) => (
    <header className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 px-4 py-2 sm:gap-3 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => {
          setStep("welcome");
        }}
        className="group inline-flex min-w-0 items-center text-left"
      >
        <BrandLogoLockup onDark={onDark} />
      </button>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        <ThemeToggle />

        <button
          type="button"
          onClick={handleSurpriseMe}
          aria-label="Surprise Me"
          title="Surprise Me"
          className={`nb-btn inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl text-xs font-extrabold text-[#111111] sm:h-auto sm:w-auto sm:px-3.5 sm:py-2 sm:text-sm ${
            onDark ? "bg-[#00BCC8]" : "bg-[#D0FF00]"
          }`}
        >
          <Dices className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
          <span className="hidden sm:inline">Surprise Me</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="nb-btn inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2.5 text-xs font-extrabold text-[#111111] sm:h-auto sm:px-3.5 sm:py-2 sm:text-sm"
        >
          <Bookmark className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
          <span>Lists</span>
          {totalSavedItems > 0 && (
            <span
              key={listsBumpTick}
              className={`rounded-md bg-[#111111] px-1.5 py-0.5 text-[10px] font-extrabold text-[#D0FF00] ${
                listsBumpTick > 0 ? "nb-micro-bounce" : ""
              }`}
            >
              {totalSavedItems}
            </span>
          )}
        </button>
      </div>
    </header>
  );

  return (
    <>
      {step === "welcome" ? (
        <div className="flex min-h-dvh w-full max-w-full flex-col overflow-x-clip">
          {renderHeader(false)}
          <WelcomeScreen
            onStart={() => {
              pendingStepFocusRef.current = "step";
              setStep(1);
            }}
          />
        </div>
      ) : (
        <div className="w-full max-w-full overflow-x-clip">
          {renderHeader(false)}

          {step !== "results" ? (
            <main className="mx-auto w-full max-w-5xl px-4 pb-8 pt-5 sm:px-6 sm:pt-6 lg:px-8">
              {/* Compact Progress Navigation + Visible Reset Button */}
              <div className="mb-5 flex items-center justify-between gap-2 sm:mb-6 sm:gap-2.5">
                <nav
                  aria-label="Discovery steps"
                  className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 sm:gap-2"
                >
                  {[
                    {
                      num: 1 as const,
                      label: hasPickedMood
                        ? `1. ${selectedMood.label}`
                        : "1. Mood",
                    },
                    {
                      num: 2 as const,
                      label: hasPickedOccasion
                        ? `2. ${selectedOccasion.label.replace("Watching ", "")}`
                        : "2. Occasion",
                    },
                    {
                      num: 3 as const,
                      label: canAccessDiscoveryStep(3, stepCompletion)
                        ? selectedDiscovery.id === "balanced"
                          ? "3. Balanced"
                          : selectedDiscovery.id === "hidden-gems"
                            ? "3. Gems"
                            : "3. Popular"
                        : "3. Style",
                    },
                  ].map((item) => {
                    const isCurrent = step === item.num;
                    const canAccess = canAccessDiscoveryStep(
                      item.num,
                      stepCompletion
                    );
                    const isDone =
                      (item.num === 1 && hasPickedMood) ||
                      (item.num === 2 && hasPickedOccasion);
                    return (
                      <button
                        key={item.num}
                        type="button"
                        disabled={!canAccess}
                        aria-disabled={!canAccess}
                        title={
                          !canAccess
                            ? "Complete previous steps first"
                            : undefined
                        }
                        onClick={() => navigateToStep(item.num)}
                        className={`shrink-0 whitespace-nowrap rounded-xl border-2 border-[#111111] px-2.5 py-1 text-[11px] font-extrabold transition sm:px-3.5 sm:py-1.5 sm:text-sm ${
                          isCurrent
                            ? "bg-[#111111] text-[#D0FF00] shadow-[3px_3px_0px_#00BCC8]"
                            : !canAccess
                            ? "nb-step-locked shadow-none"
                            : isDone
                            ? "bg-[#D0FF00] text-[#111111] shadow-[2px_2px_0px_#111111]"
                            : "bg-white text-[#111111] shadow-[2px_2px_0px_#111111] hover:bg-[#00BCC8]/20"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </nav>

                <button
                  type="button"
                  onClick={handleResetAllSettings}
                  disabled={!hasCustomSettings}
                  className="nb-btn inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#111111] hover:bg-[#FF5C8D] hover:text-white disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-sm"
                >
                  <RotateCcw className="h-3 w-3 stroke-[2.5] sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>

              {/* STEP 1: MOOD */}
              {step === 1 && (
                <section
                  key="step-1"
                  ref={stepSectionRef}
                  className="animate-step scroll-mt-20"
                  aria-labelledby="step-mood-heading"
                >
                  <div className="mb-5 flex items-start justify-between gap-2.5 sm:mb-6 sm:items-end sm:gap-3">
                    <div>
                      <h1
                        id="step-mood-heading"
                        ref={stepHeadingRef}
                        tabIndex={-1}
                        className="font-display text-3xl uppercase leading-[1.05] tracking-tight text-[#111111] outline-none sm:text-5xl"
                      >
                        What&apos;s the mood tonight?
                      </h1>
                      <p className="mt-1.5 text-xs font-medium text-[#4B4F58] sm:text-sm">
                        Describe your exact vibe with AI or tap a mood below.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border-2 border-[#111111] bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#111111] sm:px-2.5 sm:py-1 sm:text-xs">
                      Step 1 / 3
                    </span>
                  </div>

                  {/* Cloudflare Workers AI — Natural-Language Vibe Search */}
                  <form
                    ref={aiFormRef}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleAiVibeSubmit();
                    }}
                    className="scroll-mt-20 rounded-2xl border-2 border-[#111111] bg-white p-3.5 shadow-[3px_3px_0px_#111111] sm:p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Sparkles
                          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#111111]"
                          aria-hidden="true"
                        />
                        <input
                          ref={aiInputRef}
                          type="text"
                          value={aiVibePrompt}
                          onChange={(e) => {
                            const next = e.target.value;
                            setAiVibePrompt(next);
                            if (next.trim().length === 0) {
                              setAiVibeInputError(null);
                            } else {
                              const check = validateVibeInput(next);
                              setAiVibeInputError(check.ok ? null : check.message);
                            }
                          }}
                          maxLength={MAX_VIBE_CHARS}
                          placeholder='Describe your vibe... e.g. "gritty 90s thriller under 2 hrs"'
                          aria-label="Describe your movie vibe for AI recommendations"
                          aria-invalid={Boolean(aiVibeInputError)}
                          aria-describedby={aiVibeInputError ? "ai-vibe-error" : undefined}
                          className={`w-full rounded-xl border-2 bg-[#FAFBF7] py-2.5 pl-9 pr-9 text-xs font-semibold text-[#111111] placeholder:text-[#6B707B] focus:bg-white focus:outline-none sm:text-sm ${
                            aiVibeInputError ? "border-[#FF5C8D]" : "border-[#111111]"
                          }`}
                        />
                        {aiVibePrompt.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAiVibePrompt("");
                              setAiVibeInputError(null);
                              aiInputRef.current?.focus();
                            }}
                            aria-label="Clear prompt"
                            title="Clear prompt"
                            className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-[#4B4F58] transition hover:bg-[#111111]/10 hover:text-[#111111]"
                          >
                            <X className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={aiVibeLoading || !validateVibeInput(aiVibePrompt).ok}
                        className="nb-btn nb-ai-submit inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D0FF00] px-4 py-2.5 text-xs font-extrabold text-[#111111] disabled:cursor-not-allowed sm:text-sm"
                      >
                        <Sparkles className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                        {aiVibeLoading ? "Matching..." : "AI Match"}
                      </button>
                    </div>
                    {aiVibeInputError && (
                      <p
                        id="ai-vibe-error"
                        role="alert"
                        className="mt-2 text-xs font-bold text-[#D81B60]"
                      >
                        {aiVibeInputError}
                      </p>
                    )}

                    {/* Compact Watching With + Region/Apps Context Row */}
                    <div className="mt-3 flex flex-col gap-2.5 border-t-2 border-dashed border-[#111111]/15 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Watching with"
                      >
                        <span className="mr-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#4B4F58]">
                          Watching with:
                        </span>
                        {WATCHING_WITH_OPTIONS.map((opt) => {
                          const active = watchingWith === opt.id;
                          const { Icon, swatch } = WATCHING_WITH_CHIP_META[opt.id];
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setWatchingWith(opt.id);
                                setPrefs((p) => ({
                                  ...p,
                                  occasion: watchingWithToOccasion(opt.id),
                                }));
                              }}
                              className={`nb-watch-chip inline-flex min-h-[38px] items-center gap-2 rounded-xl py-1 pl-1.5 pr-3 text-xs font-extrabold tracking-tight ${
                                active ? "nb-watch-chip-active" : ""
                              }`}
                            >
                              <span
                                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111] ${
                                  active ? "bg-white/80 text-[#111111]" : swatch
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5 stroke-[2.4]" aria-hidden="true" />
                              </span>
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative flex flex-wrap items-center gap-2">
                        {memoryHiddenCount > 0 && (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#111111]/25 bg-[#FAFBF7] px-2 py-1 text-[10px] font-bold text-[#4B4F58]">
                            <span>
                              Skipped {memoryHiddenCount}{" "}
                              {memoryHiddenCount === 1 ? "movie" : "movies"} you&apos;ve seen
                            </span>
                            <button
                              type="button"
                              onClick={handleClearFeedbackMemory}
                              className="font-extrabold text-[#111111] underline decoration-1 underline-offset-2 hover:text-[#008C96]"
                            >
                              Clear
                            </button>
                          </span>
                        )}

                        <button
                          type="button"
                          aria-expanded={regionPopoverOpen}
                          onClick={() => setRegionPopoverOpen((v) => !v)}
                          className={`nb-watch-chip inline-flex min-h-[38px] items-center gap-2 rounded-xl py-1 pl-1.5 pr-3 text-xs font-extrabold tracking-tight ${
                            regionPopoverOpen || streamingPrefs.subscriptions.length > 0
                              ? "ring-1 ring-[#00BCC8]/50"
                              : ""
                          }`}
                        >
                          <span className="nb-swatch-teal inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#111111]">
                            <Globe className="h-3.5 w-3.5 stroke-[2.4]" aria-hidden="true" />
                          </span>
                          <span>
                            {getRegionDisplayShort(streamingPrefs.region)}
                            {streamingPrefs.subscriptions.length > 0
                              ? ` · ${streamingPrefs.subscriptions.length} ${
                                  streamingPrefs.subscriptions.length === 1 ? "app" : "apps"
                                }`
                              : " · Apps"}
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 stroke-[2.5] transition-transform duration-150 ${
                              regionPopoverOpen ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>

                    {regionPopoverOpen && (
                      <div className="mt-2.5 rounded-xl border-2 border-[#111111] bg-[#FAFBF7] p-3 text-xs shadow-[2.5px_2.5px_0px_#111111]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="streaming-region-select"
                            className="text-[11px] font-extrabold uppercase tracking-wider text-[#111111]"
                          >
                            Streaming region &amp; your apps
                          </label>
                          <select
                            id="streaming-region-select"
                            value={streamingPrefs.region}
                            onChange={(e) =>
                              handleUpdateStreamingPrefs({
                                ...streamingPrefs,
                                region: e.target.value,
                              })
                            }
                            className="rounded-lg border-[1.5px] border-[#111111] bg-white px-2.5 py-1 text-xs font-bold text-[#111111]"
                          >
                            {SUPPORTED_REGIONS.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.label} ({r.short})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {COMMON_STREAMING_APPS.map((app) => {
                            const selected =
                              streamingPrefs.subscriptions.includes(app.id);
                            return (
                              <button
                                key={app.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => {
                                  const nextSubs = selected
                                    ? streamingPrefs.subscriptions.filter(
                                        (id) => id !== app.id
                                      )
                                    : [...streamingPrefs.subscriptions, app.id];
                                  handleUpdateStreamingPrefs({
                                    ...streamingPrefs,
                                    subscriptions: nextSubs,
                                  });
                                }}
                                className={`nb-app-chip inline-flex min-h-[38px] items-center gap-2 rounded-xl py-1 pl-1.5 pr-3 text-xs font-extrabold tracking-tight ${
                                  selected ? "nb-app-chip-selected" : ""
                                }`}
                              >
                                <StreamingBrandIcon appId={app.id} />
                                <span>{app.label}</span>
                                {selected && (
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0 stroke-[2.75]"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </form>

                  {/* Centered Neo-Brutalist OR Divider */}
                  <div className="relative my-5 flex items-center justify-center">
                    <div className="h-[2px] w-full bg-[#111111]/20" aria-hidden="true" />
                    <span className="absolute rounded-full border-2 border-[#111111] bg-[#FAFBF7] px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-widest text-[#111111] shadow-[2px_2px_0px_#111111]">
                      OR
                    </span>
                  </div>

                  {/* Step 1 Mood Grid Section Header */}
                  <div className="mb-3.5 text-left">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#4B4F58]">
                      STEP 1 OF 3 · ZERO TYPING
                    </p>
                    <h2 className="mt-0.5 font-display text-xl uppercase leading-tight text-[#111111] sm:text-2xl">
                      Pick a mood to start
                    </h2>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-4">
                    {MOOD_OPTIONS.map((mood) => {
                      const Icon = MOOD_ICONS[mood.id];
                      const swatch = MOOD_SWATCH[mood.id];
                      const isSelected = hasPickedMood && prefs.mood === mood.id;

                      return (
                        <div key={mood.id} className="relative min-w-0 sm:pt-3">
                          <div
                            aria-hidden="true"
                            className={`absolute left-3.5 top-0 hidden h-4 w-20 rounded-t-lg border-[2.5px] border-b-0 border-[#111111] sm:block ${swatch.tab}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleSelectMood(mood.id)}
                            className={`nb-card nb-interactive flex h-full w-full flex-col items-center justify-center rounded-2xl px-2 py-4.5 text-center sm:items-start sm:justify-between sm:p-5 sm:text-left ${
                              isSelected ? "nb-selected-card" : "bg-white"
                            }`}
                          >
                            <span
                              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#111111] text-[#111111] ${
                                isSelected ? "nb-selected-icon" : swatch.iconBg
                              }`}
                            >
                              <Icon
                                className="h-5 w-5 stroke-[2.4]"
                                aria-hidden="true"
                              />
                            </span>

                            <div className="mt-3 w-full min-w-0 sm:mt-5">
                              <span className="block break-words text-[11px] font-extrabold leading-tight text-[#111111] sm:text-lg">
                                {mood.label}
                              </span>
                              <span className="mt-1 hidden text-xs font-medium leading-snug text-[#4B4F58] sm:block">
                                {mood.tagline}
                              </span>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick shortcut bar below the mood grid */}
                  <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border-2 border-[#111111] bg-white px-4 py-3 shadow-[3px_3px_0px_#111111] sm:mt-7">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#111111] sm:text-sm">
                        Can&apos;t decide on a mood?
                      </p>
                      <p className="text-[11px] font-medium text-[#4B4F58] sm:text-xs">
                        Let us spin up 3 great picks right away.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSurpriseMe}
                      className="nb-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#00BCC8] px-3.5 py-2 text-xs font-extrabold text-[#111111] sm:text-sm"
                    >
                      <Dices className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                      Surprise Me
                    </button>
                  </div>
                </section>
              )}

              {/* STEP 2: VIEWING OCCASION */}
              {step === 2 && (
                <section
                  key="step-2"
                  ref={stepSectionRef}
                  className="animate-step scroll-mt-20"
                  aria-labelledby="step-occasion-heading"
                >
                  <div className="mb-4 flex items-start justify-between gap-2.5 sm:mb-5 sm:items-end sm:gap-3">
                    <div>
                      <h1
                        id="step-occasion-heading"
                        ref={stepHeadingRef}
                        tabIndex={-1}
                        className="font-display text-2xl uppercase leading-tight text-[#111111] outline-none sm:text-4xl"
                      >
                        Who&apos;s watching with you?
                      </h1>
                      <p className="mt-1 text-xs font-medium text-[#4B4F58] sm:text-sm">
                        We&apos;ll tune the tone for your crowd.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border-2 border-[#111111] bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#111111] sm:px-2.5 sm:py-1 sm:text-xs">
                      Step 2 / 3
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                    {OCCASION_OPTIONS.map((occ) => {
                      const Icon = OCCASION_ICONS[occ.id];
                      const swatch = OCCASION_SWATCH[occ.id];
                      const isSelected =
                        hasPickedOccasion && prefs.occasion === occ.id;

                      return (
                        <div key={occ.id} className="relative pt-2.5 sm:pt-3">
                          <div
                            aria-hidden="true"
                            className={`absolute left-3.5 top-0 h-3.5 w-20 rounded-t-lg border-[2.5px] border-b-0 border-[#111111] sm:left-4 sm:h-4 sm:w-24 ${swatch}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleSelectOccasion(occ.id)}
                            className={`nb-card nb-interactive flex w-full items-center gap-3.5 rounded-2xl p-4 text-left sm:gap-4 sm:p-6 ${
                              isSelected ? "nb-selected-card" : "bg-white"
                            }`}
                          >
                            <span
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#111111] text-[#111111] sm:h-13 sm:w-13 ${
                                isSelected ? "nb-selected-icon" : swatch
                              }`}
                            >
                              <Icon
                                className="h-5 w-5 stroke-[2.4] sm:h-6 sm:w-6"
                                aria-hidden="true"
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block text-base font-extrabold text-[#111111] sm:text-lg">
                                {occ.label}
                              </span>
                              <span className="mt-0.5 block text-xs font-medium text-[#4B4F58] sm:text-sm">
                                {occ.description}
                              </span>
                            </div>
                            <ArrowRight
                              className="h-4 w-4 shrink-0 stroke-[2.5] text-[#111111] sm:h-5 sm:w-5"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => {
                        pendingStepFocusRef.current = "step";
                        setStep(1);
                      }}
                      className="nb-btn inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-[#111111]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Back to mood
                    </button>
                  </div>
                </section>
              )}

              {/* STEP 3: DISCOVERY MODE + OPTIONAL FILTERS */}
              {step === 3 && (
                <section
                  key="step-3"
                  ref={stepSectionRef}
                  className="animate-step scroll-mt-20"
                  aria-labelledby="step-discovery-heading"
                >
                  <div className="mb-4 flex items-start justify-between gap-2.5 sm:mb-5 sm:items-end sm:gap-3">
                    <div>
                      <h1
                        id="step-discovery-heading"
                        ref={stepHeadingRef}
                        tabIndex={-1}
                        className="font-display text-2xl uppercase leading-tight text-[#111111] outline-none sm:text-4xl"
                      >
                        How adventurous should we get?
                      </h1>
                      <p className="mt-1 text-xs font-medium text-[#4B4F58] sm:text-sm">
                        Pick popular hits or hidden gems, plus optional filters.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border-2 border-[#111111] bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#111111] sm:px-2.5 sm:py-1 sm:text-xs">
                      Step 3 / 3
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                    {DISCOVERY_OPTIONS.map((opt) => {
                      const Icon = DISCOVERY_ICONS[opt.id];
                      const swatch = DISCOVERY_SWATCH[opt.id];
                      const isSelected = prefs.discoveryMode === opt.id;
                      return (
                        <div key={opt.id} className="relative pt-2.5 sm:pt-3">
                          <div
                            aria-hidden="true"
                            className={`absolute left-3.5 top-0 h-3.5 w-20 rounded-t-lg border-[2.5px] border-b-0 border-[#111111] sm:left-4 sm:h-4 sm:w-24 ${swatch}`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPrefs((p) => ({ ...p, discoveryMode: opt.id }))
                            }
                            className={`nb-card nb-interactive flex h-full w-full flex-row items-start gap-3.5 rounded-2xl p-4 text-left sm:flex-col sm:items-stretch sm:justify-between sm:gap-0 sm:p-5 ${
                              isSelected ? "nb-selected-card" : "bg-white"
                            }`}
                          >
                            <div className="flex shrink-0 items-center justify-between gap-2">
                              <span
                                className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#111111] text-[#111111] sm:h-11 sm:w-11 ${
                                  isSelected ? "nb-selected-icon" : swatch
                                }`}
                              >
                                <Icon
                                  className="h-5 w-5 stroke-[2.4]"
                                  aria-hidden="true"
                                />
                              </span>
                              <span className="nb-card-badge hidden rounded-full border-2 border-[#111111] bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#111111] sm:inline-block">
                                {opt.badge}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1 sm:mt-5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-base font-extrabold leading-snug text-[#111111] sm:text-lg">
                                  {opt.label}
                                </span>
                                <span className="nb-card-badge shrink-0 whitespace-nowrap rounded-full border-2 border-[#111111] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#111111] sm:hidden">
                                  {opt.badge}
                                </span>
                              </div>
                              <span className="mt-1 block text-xs font-medium leading-snug text-[#4B4F58] sm:leading-relaxed">
                                {opt.tagline}
                              </span>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Simple Format Pills: Movies / Animation / All */}
                  <div className="mt-5">
                    <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#4B4F58]">
                      Show me:
                    </span>
                    <div className="grid w-full grid-cols-3 gap-2 sm:inline-grid sm:w-auto">
                      {FORMAT_OPTIONS.map((opt) => {
                        const active = (prefs.format ?? "movies") === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setPrefs((p) => ({ ...p, format: opt.id }))
                            }
                            className={`inline-flex h-10 w-full items-center justify-center rounded-full border-2 border-[#111111] px-3 text-xs font-extrabold transition sm:h-auto sm:px-5 sm:py-1.5 sm:text-sm ${
                              active
                                ? "bg-[#D0FF00] text-[#111111] shadow-[2px_2px_0px_#111111]"
                                : "bg-white text-[#111111] hover:bg-[#00BCC8]/20"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Filters Accordion */}
                  <div ref={filtersPanelRef} className="nb-card mt-4 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        const nextOpen = !showFilters;
                        setShowFilters(nextOpen);
                        if (nextOpen) {
                          afterLayoutPaint(() =>
                            scrollToElement(filtersPanelRef.current, {
                              align: "nearest",
                              offsetPx: 24,
                            })
                          );
                        }
                      }}
                      aria-expanded={showFilters}
                      className="flex w-full items-center justify-between px-5 py-4 text-left"
                    >
                      <span className="inline-flex flex-wrap items-center gap-2 text-sm font-extrabold text-[#111111]">
                        <SlidersHorizontal
                          className="h-4 w-4 text-[#008C96]"
                          aria-hidden="true"
                        />
                        Optional filters
                        <span className="text-xs font-medium text-[#4B4F58]">
                          (Language, runtime, era)
                        </span>
                        {activeFilterCount > 0 && (
                          <span className="rounded-full border-2 border-[#111111] bg-[#00BCC8] px-2 py-0.5 text-xs font-extrabold text-[#111111]">
                            {activeFilterCount} active
                          </span>
                        )}
                      </span>
                      {showFilters ? (
                        <ChevronUp className="h-4 w-4 text-[#111111]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[#111111]" />
                      )}
                    </button>

                    {showFilters && (
                      <div className="grid gap-4 border-t-2 border-[#111111] px-5 py-5 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="filter-language"
                            className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#111111]"
                          >
                            Language
                          </label>
                          <select
                            id="filter-language"
                            value={prefs.language}
                            onChange={(e) =>
                              setPrefs((p) => ({
                                ...p,
                                language: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border-2 border-[#111111] bg-[#FAFBF7] px-3.5 py-2.5 text-sm font-bold text-[#111111] focus:bg-white focus:outline-none"
                          >
                            {LANGUAGE_OPTIONS.map((l) => (
                              <option key={l.code || "any"} value={l.code}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                            Runtime
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            {RUNTIME_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setPrefs((p) => ({ ...p, runtime: opt.id }))
                                }
                                className={`rounded-xl border-2 border-[#111111] px-3 py-2 text-left text-xs transition ${
                                  prefs.runtime === opt.id
                                    ? "bg-[#00BCC8] font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111]"
                                    : "bg-[#FAFBF7] font-bold text-[#111111] hover:bg-white"
                                }`}
                              >
                                <span className="block">{opt.label}</span>
                                <span className="text-[11px] opacity-80">
                                  {opt.hint}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                            Release period
                          </span>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {RELEASE_PERIOD_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setPrefs((p) => ({
                                    ...p,
                                    releasePeriod: opt.id,
                                  }))
                                }
                                className={`rounded-xl border-2 border-[#111111] px-2.5 py-2 text-left text-xs transition ${
                                  prefs.releasePeriod === opt.id
                                    ? "bg-[#00BCC8] font-extrabold text-[#111111] shadow-[2px_2px_0px_#111111]"
                                    : "bg-[#FAFBF7] font-bold text-[#111111] hover:bg-white"
                                }`}
                              >
                                <span className="block">{opt.label}</span>
                                <span className="text-[10px] opacity-80">
                                  {opt.hint}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {activeFilterCount > 0 && (
                          <div className="sm:col-span-2">
                            <button
                              type="button"
                              onClick={resetOptionalFilters}
                              className="text-xs font-extrabold text-[#111111] underline decoration-2 underline-offset-4 hover:text-[#008C96]"
                            >
                              Clear optional filters
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Primary Action Row */}
                  <div className="mt-6 flex items-stretch gap-3 sm:justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        pendingStepFocusRef.current = "step";
                        setStep(2);
                      }}
                      className="nb-btn inline-flex h-14 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-white px-5 text-sm font-extrabold text-[#111111]"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      Back
                    </button>

                    <button
                      type="button"
                      disabled={
                        !canGenerateRecommendations(stepCompletion) || loading
                      }
                      onClick={handleGetPicks}
                      className="nb-btn inline-flex h-14 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#D0FF00] px-5 font-display text-sm uppercase text-[#111111] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none sm:px-7 sm:text-base"
                    >
                      <Sparkles
                        className="h-5 w-5 shrink-0 stroke-[2.5]"
                        aria-hidden="true"
                      />
                      Find My Movie
                    </button>
                  </div>
                </section>
              )}
            </main>
          ) : (
            /* RESULTS VIEW */
            <main className="mx-auto w-full max-w-5xl px-4 pb-8 pt-2 sm:px-6 sm:pt-3 lg:px-8">
            <section
              key="step-results"
              ref={resultsSectionRef}
              className="animate-step scroll-mt-16"
              aria-label="Movie recommendations"
            >
              <div className="mb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold sm:text-xs">
                    {isSimilarView ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#111111] px-2.5 py-0.5 text-[#D0FF00]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        SIMILAR MOVIES
                      </span>
                    ) : activeAiPrompt !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-0.5 text-[#111111]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        AI Vibe Match
                      </span>
                    ) : (
                      <>
                        <span className="rounded-lg border-2 border-[#111111] bg-[#D0FF00] px-2.5 py-0.5 text-[#111111]">
                          {selectedMood.label}
                        </span>
                        <span className="rounded-lg border-2 border-[#111111] bg-white px-2.5 py-0.5 text-[#111111]">
                          {selectedOccasion.label}
                        </span>
                        <span className="rounded-lg border-2 border-[#111111] bg-[#00BCC8] px-2.5 py-0.5 text-[#111111]">
                          {selectedDiscovery.label}
                        </span>
                        {prefs.format && prefs.format !== "movies" && (
                          <span className="rounded-lg border-2 border-[#111111] bg-[#FF5C8D] px-2.5 py-0.5 text-white">
                            {FORMAT_OPTIONS.find((f) => f.id === prefs.format)?.label}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <h1
                    ref={resultsHeadingRef}
                    tabIndex={-1}
                    className="mt-1.5 font-display text-xl uppercase leading-tight text-[#111111] outline-none sm:text-3xl"
                  >
                    {isSimilarView && similarAnchor
                      ? `More Like ${similarAnchor.title}`
                      : timeCopy.heading}
                  </h1>
                </div>

                <div
                  className={`grid w-full shrink-0 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-2 ${
                    isSimilarView
                      ? "grid-cols-[1.4fr_1fr]"
                      : "grid-cols-[1.25fr_1fr_0.9fr]"
                  }`}
                >
                  {(() => {
                    const pacing = getRefreshPacingState(vibeRefreshCount);
                    const disabled = isSimilarView
                      ? activeLoading
                      : activeLoading || !pacing.canRefresh;
                    return (
                      <button
                        type="button"
                        onClick={handleFindAnother}
                        disabled={disabled}
                        className={`nb-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold text-[#111111] disabled:cursor-not-allowed disabled:opacity-60 sm:gap-2 sm:px-3.5 sm:text-sm ${
                          isSimilarView ? "bg-[#D0FF00]" : "bg-[#00BCC8]"
                        }`}
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 shrink-0 stroke-[2.5] sm:h-4 sm:w-4 ${
                            activeLoading ? "animate-spin" : ""
                          }`}
                          aria-hidden="true"
                        />
                        {isSimilarView ? "Next Similar Pick" : pacing.buttonLabel}
                      </button>
                    );
                  })()}

                  {!isSimilarView &&
                    (activeAiPrompt !== null ? (
                      <button
                        type="button"
                        onClick={() => {
                          setThisOrThatOpen(false);
                          setTicketStubMovie(null);
                          pendingStepFocusRef.current = "edit_vibe";
                          setStep(1);
                        }}
                        className="nb-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2.5 text-xs font-extrabold text-[#111111] sm:px-3.5 sm:text-sm"
                      >
                        <Sparkles
                          className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                          aria-hidden="true"
                        />
                        Edit Vibe
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setThisOrThatOpen(false);
                          setTicketStubMovie(null);
                          pendingStepFocusRef.current = "step";
                          setStep(3);
                        }}
                        className="nb-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2.5 text-xs font-extrabold text-[#111111] sm:px-3.5 sm:text-sm"
                      >
                        <SlidersHorizontal
                          className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                          aria-hidden="true"
                        />
                        Tune
                      </button>
                    ))}

                  <button
                    type="button"
                    onClick={handleResetAllSettings}
                    className="nb-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2.5 text-xs font-extrabold text-[#111111] hover:bg-[#FF5C8D] hover:text-white sm:px-3.5 sm:text-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0 stroke-[2.5] sm:h-4 sm:w-4" aria-hidden="true" />
                    Reset
                  </button>
                </div>
              </div>

              {/* Neo-Brutalist Folder Tabs when "More Like This" is open */}
              {similarAnchor && (
                <div
                  role="tablist"
                  aria-label="Recommendation views"
                  className="mb-5 flex flex-wrap items-center gap-2"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isSimilarView}
                    onClick={() => {
                      setActiveResultTab("main");
                      afterLayoutPaint(() =>
                        scrollToElement(resultsSectionRef.current, {
                          align: "top",
                          offsetPx: 20,
                        })
                      );
                    }}
                      className={`rounded-xl border-2 border-[#111111] px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                      !isSimilarView
                        ? "bg-[#D0FF00] text-[#111111] shadow-[3px_3px_0px_#111111]"
                        : "bg-white text-[#111111] hover:bg-[#FAFBF7]"
                    }`}
                  >
                    Best Match{results.length > 1 ? ` (${results.length})` : ""}
                  </button>

                  <div
                    className={`inline-flex items-center rounded-xl border-2 border-[#111111] transition ${
                      isSimilarView
                        ? "bg-[#00BCC8] text-[#111111] shadow-[3px_3px_0px_#111111]"
                        : "bg-white text-[#111111] hover:bg-[#FAFBF7]"
                    }`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSimilarView}
                      onClick={() => {
                        setActiveResultTab("similar");
                        afterLayoutPaint(() =>
                          scrollToElement(resultsSectionRef.current, {
                            align: "top",
                            offsetPx: 20,
                          })
                        );
                      }}
                      className="inline-flex items-center gap-1.5 py-2 pl-3.5 pr-2 text-xs font-extrabold sm:text-sm"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="max-w-[180px] truncate sm:max-w-none">
                        More Like {similarAnchor.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSimilarAnchor(null);
                        setSimilarMovies([]);
                        setActiveResultTab("main");
                      }}
                      aria-label={`Close More Like ${similarAnchor.title} tab`}
                      className="mr-1.5 rounded-lg p-1 text-[#111111] transition hover:bg-black/10"
                    >
                      <X className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              )}

              {/* Notices */}
              {!isSimilarView && !activeLoading && (() => {
                const heroStreamStatus =
                  activeMovies[0] && streamingPrefs.subscriptions.length > 0
                    ? evaluateStreamingAvailability(
                        activeMovies[0],
                        streamingPrefs.region,
                        streamingPrefs.subscriptions
                      )
                    : null;
                const selectedSubNames = streamingPrefs.subscriptions
                  .map(
                    (id) =>
                      COMMON_STREAMING_APPS.find((a) => a.id === id)?.label ?? id
                  )
                  .slice(0, 2)
                  .join(" / ");
                const subscriptionMismatchNotice =
                  heroStreamStatus && heroStreamStatus.status !== "on_your_apps"
                    ? heroStreamStatus.status === "other_apps"
                      ? `Not included on ${selectedSubNames} (${getRegionDisplayShort(streamingPrefs.region)}) — streams on ${heroStreamStatus.otherProviders
                          .slice(0, 2)
                          .map((p) => p.name)
                          .join(", ")}.`
                      : `Could not confirm availability on ${selectedSubNames} (${getRegionDisplayShort(streamingPrefs.region)}) right now — check rent/buy options below.`
                    : null;

                if (
                  !aiVibeSummary &&
                  !relaxationNotice &&
                  !apiNotice &&
                  !subscriptionMismatchNotice
                ) {
                  return null;
                }

                return (
                  <div className="my-2.5 space-y-2">
                    {aiVibeSummary && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#111111] bg-[#D0FF00]/45 px-3 py-1.5 text-xs font-bold text-[#111111]">
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">Matched for: {aiVibeSummary}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiVibeSummary(null)}
                          aria-label="Dismiss AI vibe summary"
                          className="shrink-0 rounded-lg p-1 hover:bg-[#111111]/10"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                    {subscriptionMismatchNotice && (
                      <div className="flex items-start gap-2.5 rounded-2xl border-2 border-[#111111] bg-[#FFD400]/30 px-4 py-2.5 text-xs font-bold text-[#111111] sm:text-sm">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{subscriptionMismatchNotice}</span>
                      </div>
                    )}
                    {relaxationNotice && (
                      <div className="flex items-start gap-2.5 rounded-2xl border-2 border-[#111111] bg-[#00BCC8]/20 px-4 py-3 text-xs font-bold text-[#111111] sm:text-sm">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{relaxationNotice}</span>
                      </div>
                    )}
                    {apiNotice && (
                      <div className="flex items-start gap-2.5 rounded-2xl border-2 border-[#111111] bg-[#D0FF00]/35 px-4 py-3 text-xs font-bold text-[#111111] sm:text-sm">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{apiNotice}</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Anti-Rabbit-Hole Pacing Nudge (when refresh cap reached) */}
              {!isSimilarView &&
                !activeLoading &&
                activeMovies.length > 0 &&
                (() => {
                  const pacing = getRefreshPacingState(vibeRefreshCount);
                  if (!pacing.nudgeMessage) return null;
                  return (
                    <div className="mb-3 rounded-2xl border-2 border-[#111111] bg-white px-3.5 py-2.5 shadow-[3px_3px_0px_#111111]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold leading-snug text-[#4B4F58]">
                          {pacing.nudgeMessage}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {tiebreakerPreview.optionB && (
                            <button
                              type="button"
                              onClick={() => setThisOrThatOpen(true)}
                              className="nb-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#D0FF00] px-3 text-xs font-extrabold text-[#111111]"
                            >
                              <Swords className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              Help Me Choose (A vs B)
                            </button>
                          )}
                          {pacing.stage === "paused" && (
                            <>
                              <button
                                type="button"
                                onClick={handlePickOneForMe}
                                className="nb-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#00BCC8] px-3 text-xs font-extrabold text-[#111111]"
                              >
                                <Dices className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                                Random Tie-Breaker
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setThisOrThatOpen(false);
                                  setTicketStubMovie(null);
                                  pendingStepFocusRef.current = activeAiPrompt ? "edit_vibe" : "step";
                                  setStep(activeAiPrompt ? 1 : 3);
                                }}
                                className="nb-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#FAFBF7] px-3 text-xs font-extrabold text-[#111111]"
                              >
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                {activeAiPrompt ? "Try New Vibe" : "Adjust Filters"}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Loading State */}
              {activeLoading && (
                <CinemaLoader
                  mode={isSimilarView ? "similar" : "main"}
                  anchorTitle={similarAnchor?.title}
                  vibePrompt={activeAiPrompt}
                  region={getRegionDisplayShort(streamingPrefs.region)}
                  selectedAppLabels={streamingPrefs.subscriptions.map(
                    (id) =>
                      COMMON_STREAMING_APPS.find((a) => a.id === id)?.label ?? id
                  )}
                  watchingWith={watchingWith}
                />
              )}

              {/* API Error State (Zero silent fallback to mismatched movies) */}
              {!activeLoading && !isSimilarView && aiVibeApiError && activeMovies.length === 0 && (
                <div
                  role="alert"
                  className="nb-card-lg rounded-3xl px-6 py-12 text-center"
                >
                  <p className="font-display text-xl uppercase text-[#111111]">
                    {aiVibeApiError}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleFindAnother}
                      className="nb-btn inline-flex items-center gap-2 rounded-xl bg-[#D0FF00] px-5 py-2.5 text-sm font-extrabold text-[#111111]"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAiVibeApiError(null);
                        pendingStepFocusRef.current = "edit_vibe";
                        setStep(1);
                      }}
                      className="nb-btn inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-[#111111]"
                    >
                      Tweak Your Vibe
                    </button>
                  </div>
                </div>
              )}

              {/* Empty State Recovery */}
              {!activeLoading && activeMovies.length === 0 && (isSimilarView || !aiVibeApiError) && (
                <div className="nb-card-lg rounded-3xl px-6 py-12 text-center">
                  <p className="font-display text-xl uppercase text-[#111111]">
                    {isSimilarView
                      ? "No more close tonal matches left!"
                      : "No more unseen picks for this filter."}
                  </p>
                  <p className="mx-auto mt-2 max-w-md text-sm font-medium text-[#4B4F58]">
                    {isSimilarView
                      ? "Switch back to Your 3 Picks or refresh for another angle."
                      : "Widen your optional filters, try a fresh vibe, or review your Seen & Hidden lists to bring films back."}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {isSimilarView ? (
                      <button
                        type="button"
                        onClick={() => setActiveResultTab("main")}
                        className="nb-btn inline-flex items-center gap-2 rounded-xl bg-[#D0FF00] px-5 py-2.5 text-sm font-extrabold text-[#111111]"
                      >
                        Back to Your 3 Picks
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={resetOptionalFilters}
                          className="nb-btn inline-flex items-center gap-2 rounded-xl bg-[#D0FF00] px-5 py-2.5 text-sm font-extrabold text-[#111111]"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          Reset Filters
                        </button>
                        <button
                          type="button"
                          onClick={handleSurpriseMe}
                          className="nb-btn inline-flex items-center gap-2 rounded-xl bg-[#00BCC8] px-5 py-2.5 text-sm font-extrabold text-[#111111]"
                        >
                          <Dices className="h-4 w-4" aria-hidden="true" />
                          Surprise Me
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawerOpen(true)}
                          className="nb-btn inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-[#111111]"
                        >
                          Manage Watched &amp; Hidden
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Recommendations Layout: Single Highlighted Spotlight for Similar, or 1 Hero + 1 Muted Backup for Main */}
              {!activeLoading && activeMovies.length > 0 && (
                <div className="space-y-4">
                  {isSimilarView ? (
                    <div className="rounded-[32px] border-[3px] border-[#111111] bg-[#00BCC8] p-3.5 shadow-[6px_6px_0px_#111111] sm:p-5">
                      <div
                        className={
                          replacingMovieId === activeMovies[0].id
                            ? "pointer-events-none opacity-55 transition-opacity"
                            : "transition-opacity"
                        }
                      >
                        <MovieResultCard
                          movie={activeMovies[0]}
                          isSaved={savedIdSet.has(activeMovies[0].id)}
                          isPulsing={pulsingMovieId === activeMovies[0].id}
                          focusTitleOnMount={swappedMovieId === activeMovies[0].id}
                          isLockedIn={lockedInMovieId === activeMovies[0].id}
                          liveSocialStats={liveSocialStatsById[activeMovies[0].id] ?? null}
                          region={streamingPrefs.region}
                          userSubscriptions={streamingPrefs.subscriptions}
                          now={clockNow}
                          timeCopy={timeCopy}
                          onLockInTonight={handleLockInTonight}
                          onOpenTicketStub={handleOpenTicketStub}
                          onPreviewTrailer={handlePreviewTrailer}
                          onWatched={handleWatched}
                          onNotInterested={handleNotInterested}
                          onMoreLikeThis={handleMoreLikeThis}
                          onToggleSave={handleToggleSave}
                          onCardDisplayed={handleCardDisplayed}
                          onCardMeaningfulView={handleCardMeaningfulView}
                          onTrailerClick={handleTrailerClick}
                          onStreamProviderClick={handleStreamProviderClick}
                          feedbackState={
                            slateFeedbackByMovieId[activeMovies[0].id] ?? null
                          }
                          onFeedback={handleCardFeedback}
                          onSwapOnMiss={handleSwapOnMiss}
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div
                        className={
                          replacingMovieId === activeMovies[0].id
                            ? "pointer-events-none opacity-55 transition-opacity"
                            : "transition-opacity"
                        }
                      >
                        <MovieResultCard
                          movie={activeMovies[0]}
                          isSaved={savedIdSet.has(activeMovies[0].id)}
                          isPulsing={pulsingMovieId === activeMovies[0].id}
                          focusTitleOnMount={swappedMovieId === activeMovies[0].id}
                          isLockedIn={lockedInMovieId === activeMovies[0].id}
                          liveSocialStats={liveSocialStatsById[activeMovies[0].id] ?? null}
                          region={streamingPrefs.region}
                          userSubscriptions={streamingPrefs.subscriptions}
                          now={clockNow}
                          timeCopy={timeCopy}
                          onLockInTonight={handleLockInTonight}
                          onOpenTicketStub={handleOpenTicketStub}
                          onPreviewTrailer={handlePreviewTrailer}
                          onWatched={handleWatched}
                          onNotInterested={handleNotInterested}
                          onMoreLikeThis={handleMoreLikeThis}
                          onToggleSave={handleToggleSave}
                          onCardDisplayed={handleCardDisplayed}
                          onCardMeaningfulView={handleCardMeaningfulView}
                          onTrailerClick={handleTrailerClick}
                          onStreamProviderClick={handleStreamProviderClick}
                          feedbackState={
                            slateFeedbackByMovieId[activeMovies[0].id] ?? null
                          }
                          onFeedback={handleCardFeedback}
                          onSwapOnMiss={handleSwapOnMiss}
                        />
                      </div>

                      {/* 1 Hero + 1 Muted Backup Footer Peek + On-Demand Pool Drawer */}
                      {(() => {
                        const backupMovie = tiebreakerPreview.optionB;
                        const totalUniquePoolCount = Array.from(
                          new Map(
                            sessionTiebreakerPool
                              .filter((m) => !excludedIdSet.has(m.id))
                              .map((m) => [m.id, m])
                          ).values()
                        ).length;
                        const backupRuntime = backupMovie
                          ? formatSafeRuntime(backupMovie.runtime)
                          : null;

                        if (!backupMovie && activeMovies.length <= 1) return null;

                        return (
                          <div className="space-y-4">
                            <div className="nb-backup-bar flex flex-col gap-2.5 rounded-2xl border-2 border-[#111111] bg-white px-3.5 py-2.5 shadow-[3px_3px_0px_#111111] sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                {backupMovie ? (
                                  <p className="truncate text-xs font-bold text-[#4B4F58] sm:text-sm">
                                    <span className="font-extrabold uppercase tracking-wider text-[#111111]">
                                      Backup option:
                                    </span>{" "}
                                    <span className="font-extrabold text-[#111111]">
                                      {backupMovie.title}
                                    </span>
                                    {backupRuntime ? ` · ${backupRuntime}` : ""}
                                    {totalUniquePoolCount > 2
                                      ? ` · Pick 1 of ${totalUniquePoolCount}`
                                      : ""}
                                  </p>
                                ) : (
                                  <p className="text-xs font-bold text-[#4B4F58]">
                                    Only 1 eligible match left in this filter.
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {backupMovie && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handlePromoteBackup(backupMovie)}
                                      className="nb-btn inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#FAFBF7] px-3 text-xs font-extrabold text-[#111111]"
                                    >
                                      Switch to Backup
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setThisOrThatOpen(true)}
                                      className="nb-btn inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#D0FF00] px-3 text-xs font-extrabold text-[#111111]"
                                    >
                                      <Swords
                                        className="h-3.5 w-3.5 stroke-[2.5]"
                                        aria-hidden="true"
                                      />
                                      Help Me Choose (A vs B)
                                    </button>
                                  </>
                                )}
                                {totalUniquePoolCount > 1 && (
                                  <button
                                    type="button"
                                    aria-expanded={showAllBackups}
                                    onClick={() => setShowAllBackups((v) => !v)}
                                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border-2 border-[#111111] bg-white px-3 text-xs font-extrabold text-[#111111] hover:bg-[#00BCC8]/20"
                                  >
                                    <span>
                                      {showAllBackups
                                        ? "Hide Backups"
                                        : `More Options (${totalUniquePoolCount - 1})`}
                                    </span>
                                    {showAllBackups ? (
                                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            {showAllBackups && (
                              <div className="grid items-stretch gap-5 md:grid-cols-2">
                                {Array.from(
                                  new Map(
                                    [...activeMovies.slice(1), ...sessionTiebreakerPool]
                                      .filter(
                                        (m) =>
                                          m.id !== activeMovies[0].id &&
                                          !excludedIdSet.has(m.id)
                                      )
                                      .map((m) => [m.id, m])
                                  ).values()
                                ).map((movie) => (
                                  <div
                                    key={movie.id}
                                    className={`h-full ${
                                      replacingMovieId === movie.id
                                        ? "pointer-events-none opacity-55 transition-opacity"
                                        : "transition-opacity"
                                    }`}
                                  >
                                    <MovieResultCard
                                      movie={{ ...movie, role: "alternative" }}
                                      isSaved={savedIdSet.has(movie.id)}
                                      isPulsing={pulsingMovieId === movie.id}
                                      focusTitleOnMount={swappedMovieId === movie.id}
                                      region={streamingPrefs.region}
                                      userSubscriptions={streamingPrefs.subscriptions}
                                      now={clockNow}
                                      timeCopy={timeCopy}
                                      onPreviewTrailer={handlePreviewTrailer}
                                      onWatched={handleWatched}
                                      onNotInterested={handleNotInterested}
                                      onMoreLikeThis={handleMoreLikeThis}
                                      onToggleSave={handleToggleSave}
                                      onCardDisplayed={handleCardDisplayed}
                                      onCardMeaningfulView={handleCardMeaningfulView}
                                      onTrailerClick={handleTrailerClick}
                                      onStreamProviderClick={handleStreamProviderClick}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}
            </section>
          </main>
          )}
        </div>
      )}

      {/* Crawlable SEO Content & Discreet Footer */}
      <div className="mx-auto w-full max-w-5xl px-4 pb-12 sm:px-6 lg:px-8">
        {belowContent}

        <footer className="mt-14 flex flex-col items-center justify-between gap-3 border-t-2 border-[#111111] pt-6 text-center text-xs font-bold text-[#4B4F58] sm:flex-row sm:text-left">
          <p className="inline-flex items-center gap-2 text-[#111111]">
            <BrandLogoMark size="footer" />
            <span>© 2026 FilmRecommender.com | Fast, lightweight movie discovery.</span>
          </p>
          <p>
            Film metadata powered by{" "}
            <a
              href="https://www.themoviedb.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#111111] underline decoration-2 underline-offset-2 hover:text-[#008C96]"
            >
              TMDB
            </a>
            .
          </p>
        </footer>
      </div>

      {/* Toast Notification (+ optional 1-tap Seen-It taste calibration) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-40 flex w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-xl border-2 border-[#111111] bg-[#111111] px-4 py-2.5 text-center text-xs font-extrabold text-[#D0FF00] shadow-[4px_4px_0px_#00BCC8] sm:w-auto sm:text-sm"
        >
          <span>{toast}</span>
          {seenCalibrationMovie && (
            <button
              type="button"
              onClick={() => handleSeenLovedCalibration(seenCalibrationMovie)}
              className="rounded-lg border border-[#111111] bg-[#D0FF00] px-2.5 py-1 text-[11px] font-extrabold text-[#111111] transition hover:bg-[#00BCC8]"
            >
              Liked it → show similar
            </button>
          )}
        </div>
      )}

      {/* Inline Trailer Preview Modal */}
      <TrailerModal
        movie={trailerModalData?.movie ?? null}
        videoId={trailerModalData?.videoId ?? null}
        isLockedIn={
          trailerModalData ? lockedInMovieId === trailerModalData.movie.id : false
        }
        ctaLabel={timeCopy.ctaLabel}
        lockedLabel={timeCopy.lockedLabel}
        onClose={() => setTrailerModalData(null)}
        onLockIn={handleOpenTicketStub}
        onSwapPick={(m) => handleNotInterested(m)}
        onStreamProviderClick={handleStreamProviderClick}
      />

      {/* Shareable Ticket Stub Modal */}
      <TicketStubModal
        movie={ticketStubMovie}
        region={streamingPrefs.region}
        userSubscriptions={streamingPrefs.subscriptions}
        timeCopy={timeCopy}
        now={clockNow}
        onClose={() => setTicketStubMovie(null)}
        onPickAgain={handlePickAgainFromStub}
        onPreviewTrailer={handlePreviewTrailer}
        onStreamProviderClick={handleStreamProviderClick}
      />

      {/* 1-Round Instant A vs B Tiebreaker Modal */}
      <ThisOrThatModal
        open={thisOrThatOpen}
        activeMovie={activeMovies[0] ?? null}
        activeSet={activeMovies}
        sessionPool={sessionTiebreakerPool}
        excludedIds={excludedIdSet}
        region={streamingPrefs.region}
        userSubscriptions={streamingPrefs.subscriptions}
        now={clockNow}
        onClose={() => setThisOrThatOpen(false)}
        onSelectWinner={handleThisOrThatWinner}
      />

      {/* Local Lists Drawer */}
      <HistoryDrawer
        open={drawerOpen}
        userState={userState}
        onClose={() => setDrawerOpen(false)}
        onRemoveItem={handleRemoveSaved}
        onClearList={handleClearList}
      />
    </>
  );
}
