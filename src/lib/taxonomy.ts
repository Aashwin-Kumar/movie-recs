import type {
  ContentFormat,
  DiscoveryMode,
  MoodId,
  OccasionId,
  ReleasePeriod,
  RuntimePreference,
} from "../types/movie.ts";

export interface MoodOption {
  id: MoodId;
  label: string;
  tagline: string;
  accent: "purple" | "lime" | "coral" | "cyan";
  tmdbGenreIds: number[];
  secondaryGenreIds: number[];
  avoidGenreIds?: number[];
  /** Curated TMDB keyword IDs for secondary vibe-specific discovery (never used as a hard filter) */
  tmdbKeywordIds?: number[];
}

export const MOOD_OPTIONS: MoodOption[] = [
  // Row 1: Horror, Action, Funny, Feel-good
  {
    id: "horror",
    label: "Horror",
    tagline: "Chills, dread & late-night scares",
    accent: "coral",
    tmdbGenreIds: [27],
    secondaryGenreIds: [53, 9648],
    avoidGenreIds: [10751],
    tmdbKeywordIds: [162846, 3358, 1299, 6152], // ghost, haunted house, monster, supernatural
  },
  {
    id: "action",
    label: "Action",
    tagline: "High-stakes action & adrenaline rush",
    accent: "lime",
    tmdbGenreIds: [28],
    secondaryGenreIds: [53, 80, 878, 12],
    tmdbKeywordIds: [779, 9748, 10051, 378], // martial arts, revenge, heist, prison
  },
  {
    id: "funny",
    label: "Funny",
    tagline: "Sharp laughs & zero stress",
    accent: "lime",
    tmdbGenreIds: [35],
    secondaryGenreIds: [12, 16, 10749],
    avoidGenreIds: [27],
    tmdbKeywordIds: [179431, 9714, 15162, 6054], // buddy comedy, parody, satire, friendship
  },
  {
    id: "feel-good",
    label: "Feel-good",
    tagline: "Warm, uplifting crowd-pleasers",
    accent: "coral",
    tmdbGenreIds: [35, 10751, 10402],
    secondaryGenreIds: [18, 10749, 16, 12],
    avoidGenreIds: [27, 53],
    tmdbKeywordIds: [6054, 7312, 207317, 10683], // friendship, road trip, underdog, coming of age
  },
  // Row 2: Mind-bending, Suspenseful, Crime, Mystery
  {
    id: "mind-bending",
    label: "Mind-bending",
    tagline: "Twists that stay with you",
    accent: "purple",
    tmdbGenreIds: [878, 9648],
    secondaryGenreIds: [53, 18, 14],
    tmdbKeywordIds: [4379, 10854, 1566, 9887], // time travel, time loop, dreams, surrealism
  },
  {
    id: "suspenseful",
    label: "Suspenseful",
    tagline: "Slow-burn tension & mystery",
    accent: "cyan",
    tmdbGenreIds: [53, 9648, 80],
    secondaryGenreIds: [18, 27],
    tmdbKeywordIds: [10410, 10349, 9826, 1568], // conspiracy, survival, murder, undercover
  },
  {
    id: "crime",
    label: "Crime",
    tagline: "Heists, underworld & gritty stakes",
    accent: "lime",
    tmdbGenreIds: [80],
    secondaryGenreIds: [53, 18, 28],
    avoidGenreIds: [10751],
    tmdbKeywordIds: [10051, 10391, 703, 10291], // heist, mafia, detective, organized crime
  },
  {
    id: "mystery",
    label: "Mystery",
    tagline: "Clues, secrets & clever twists",
    accent: "cyan",
    tmdbGenreIds: [9648],
    secondaryGenreIds: [53, 80, 18],
    tmdbKeywordIds: [703, 9826, 10714, 187056], // detective, murder, serial killer, whodunit
  },
  // Row 3: Emotional, Romantic, Relaxing, Adventurous
  {
    id: "emotional",
    label: "Emotional",
    tagline: "Deep stories that hit hard",
    accent: "coral",
    tmdbGenreIds: [18, 10749],
    secondaryGenreIds: [36, 10402, 16],
    tmdbKeywordIds: [10683, 18035, 9672, 1599], // coming of age, family, based on true story, grief
  },
  {
    id: "romantic",
    label: "Romantic",
    tagline: "Chemistry, longing & love stories",
    accent: "coral",
    tmdbGenreIds: [10749],
    secondaryGenreIds: [18, 35],
    avoidGenreIds: [27],
    tmdbKeywordIds: [9673, 9840, 10226, 14534], // love, romance, soulmate, relationship
  },
  {
    id: "relaxing",
    label: "Relaxing",
    tagline: "Cozy, easy-going escape",
    accent: "cyan",
    tmdbGenreIds: [16, 10751, 14],
    secondaryGenreIds: [35, 10402, 18],
    avoidGenreIds: [27, 53, 10752],
    tmdbKeywordIds: [6054, 18330, 10683, 210024], // friendship, nature, coming of age, anime
  },
  {
    id: "adventurous",
    label: "Adventurous",
    tagline: "Big worlds & bold journeys",
    accent: "purple",
    tmdbGenreIds: [12, 14, 878],
    secondaryGenreIds: [28, 16],
    tmdbKeywordIds: [6956, 4862, 1701, 209714], // treasure hunt, quest, superhero, space
  },
];

export interface OccasionOption {
  id: OccasionId;
  label: string;
  description: string;
  preferredGenreIds: number[];
  avoidGenreIds?: number[];
}

export const OCCASION_OPTIONS: OccasionOption[] = [
  {
    id: "alone",
    label: "Watching alone",
    description: "Immersive, bold, no compromises",
    preferredGenreIds: [878, 9648, 18, 53, 80],
  },
  {
    id: "partner",
    label: "With a partner",
    description: "Engaging stories to talk about after",
    preferredGenreIds: [10749, 18, 35, 9648, 53],
  },
  {
    id: "friends",
    label: "With friends",
    description: "High energy, quotable & fun",
    preferredGenreIds: [35, 28, 12, 80, 878],
  },
  {
    id: "family",
    label: "Family movie night",
    description: "All-ages magic everyone enjoys",
    preferredGenreIds: [10751, 16, 12, 35, 14],
    // No blanket bans on Thriller/Crime/War: family suitability uses TMDB age certifications
    // and only softly penalises Horror unless the user explicitly selected Horror mood.
    avoidGenreIds: [27],
  },
];

export interface DiscoveryOption {
  id: DiscoveryMode;
  label: string;
  tagline: string;
  badge: string;
}

export const DISCOVERY_OPTIONS: DiscoveryOption[] = [
  {
    id: "popular",
    label: "Popular Picks",
    tagline: "Acclaimed hits & proven favourites",
    badge: "Crowd-tested",
  },
  {
    id: "balanced",
    label: "Balanced Recommendations",
    tagline: "Smart mix of quality & fresh picks",
    badge: "Recommended",
  },
  {
    id: "hidden-gems",
    label: "Hidden Gems",
    tagline: "Lesser-known standouts worth finding",
    badge: "Under the radar",
  },
];

export const GENRE_MAP: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

export const GENRE_NAME_TO_ID: Record<string, number> = Object.fromEntries(
  Object.entries(GENRE_MAP).map(([id, name]) => [name.toLowerCase(), Number(id)])
);

export const LANGUAGE_OPTIONS = [
  { code: "en", label: "English (Default)" },
  { code: "", label: "Any language" },
  { code: "ko", label: "Korean" },
  { code: "ja", label: "Japanese" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "hi", label: "Hindi" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
];

export const LANGUAGE_LABEL_MAP: Record<string, string> = {
  ...Object.fromEntries(
    LANGUAGE_OPTIONS.filter((l) => l.code).map((l) => [
      l.code,
      l.label.replace(" (Default)", ""),
    ])
  ),
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  kn: "Kannada",
  bn: "Bengali",
  mr: "Marathi",
  pa: "Punjabi",
  fa: "Persian",
  sv: "Swedish",
  zh: "Chinese",
  pt: "Portuguese",
  ru: "Russian",
};

export const FORMAT_OPTIONS: { id: ContentFormat; label: string }[] = [
  { id: "movies", label: "Movies" },
  { id: "animation", label: "Animation" },
  { id: "all", label: "All" },
];

export const RUNTIME_OPTIONS: { id: RuntimePreference; label: string; hint: string }[] = [
  { id: "any", label: "Any length", hint: "No limit" },
  { id: "short", label: "Quick watch", hint: "Under 95m" },
  { id: "standard", label: "Standard", hint: "95–130m" },
  { id: "epic", label: "Epic", hint: "130m+" },
];

export const RELEASE_PERIOD_OPTIONS: { id: ReleasePeriod; label: string; hint: string }[] = [
  { id: "any", label: "Any era", hint: "All years" },
  { id: "recent", label: "Recent", hint: "2020–now" },
  { id: "2010s", label: "2010s", hint: "2010–2019" },
  { id: "2000s", label: "2000s", hint: "2000–2009" },
  { id: "classic", label: "Classic", hint: "Pre-2000" },
];

export function getMoodById(id: MoodId): MoodOption {
  return MOOD_OPTIONS.find((m) => m.id === id) ?? MOOD_OPTIONS[0];
}

export function getOccasionById(id: OccasionId): OccasionOption {
  return OCCASION_OPTIONS.find((o) => o.id === id) ?? OCCASION_OPTIONS[0];
}

export function getDiscoveryById(id: DiscoveryMode): DiscoveryOption {
  return DISCOVERY_OPTIONS.find((d) => d.id === id) ?? DISCOVERY_OPTIONS[1];
}
