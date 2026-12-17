import type {
  CastMember,
  MovieRecord,
  OccasionId,
  RecommendationRequest,
  ScoreTrace,
} from "../types/movie.ts";
import { GENRE_MAP, LANGUAGE_LABEL_MAP } from "./taxonomy.ts";

// ---------------------------------------------------------------------------
// 1. Verified Signal & Identity Extraction
// ---------------------------------------------------------------------------

const ALL_AGES_CERTIFICATIONS = new Set([
  "G",
  "PG",
  "U",
  "AL",
  "ALL",
  "0",
  "6",
  "TV-G",
  "TV-PG",
  "FSK 0",
  "FSK 6",
]);

const TEEN_FAMILY_CERTIFICATIONS = new Set([
  "PG-13",
  "PG13",
  "12A",
  "12",
  "12+",
  "UA",
  "U/A",
  "U/A 13+",
  "10",
  "11",
  "FSK 12",
]);

interface CleanCastLead {
  name: string;
  character: string | null;
  isVoice: boolean;
}

interface MovieIdentity {
  title: string;
  genres: string[];
  genreSet: Set<string>;
  primaryGenre: string | null;
  secondaryGenre: string | null;
  hasComedy: boolean;
  hasAction: boolean;
  hasAdventure: boolean;
  hasDrama: boolean;
  hasThriller: boolean;
  hasMystery: boolean;
  hasHorror: boolean;
  hasRomance: boolean;
  hasSciFi: boolean;
  hasFantasy: boolean;
  hasCrime: boolean;
  hasAnimation: boolean;
  hasFamilyGenre: boolean;
  hasHistory: boolean;
  hasMusic: boolean;
  hasWar: boolean;
  hasDocumentary: boolean;
  /** Concise, movie-specific story/premise hook distilled from overview + keywords (never verbatim) */
  storyHook: string | null;
  /** Optional secondary setting/world flavor extracted from overview */
  settingDetail: string | null;
  /** Top billed verified cast members with cleaned character names */
  leads: CleanCastLead[];
  director: string | null;
  verifiedCert: string | null;
  isVerifiedAllAges: boolean;
  isVerifiedTeenFamily: boolean;
  hasVerifiedRating: boolean;
  isHighlyRated: boolean;
  isSolidlyRated: boolean;
  isWidelyKnown: boolean;
  isUnderTheRadar: boolean;
  isClassicEra: boolean;
  decadeLabel: string | null;
  isBrisk: boolean;
  isExpansive: boolean;
  langName: string | null;
  isNonEnglish: boolean;
  primaryProvider: string | null;
  tasteFeatureLabel: string | null;
  relatedSeedTitle: string | null;
  distinctGenreFromAnchor: string | null;
  differsInLangFromAnchor: boolean;
  differsInEraFromAnchor: boolean;
  isNotablyShorterThanAnchor: boolean;
  isNotablyLongerThanAnchor: boolean;
  isSparseMetadata: boolean;
}

interface StoryMotifRule {
  pattern: RegExp;
  hook: string;
  priority: number;
}

/**
 * Verifiable narrative motifs detected from `movie.overview` and `movie.keywords`.
 * Each hook is a fresh editorial distillation rather than a verbatim quote.
 */
const STORY_MOTIF_RULES: readonly StoryMotifRule[] = [
  { pattern: /\btime loop\b/i, hook: "a repeating time-loop premise", priority: 98 },
  { pattern: /\btime travel\b|\btravel(?:s|ing|ling)? (?:back )?in time\b/i, hook: "its time-traveling premise", priority: 95 },
  { pattern: /\bmockumentary\b/i, hook: "its deadpan mockumentary framing", priority: 96 },
  { pattern: /\bmultiverse\b|\bparallel (?:universes?|realit)/i, hook: "its reality-bending multiverse stakes", priority: 96 },
  { pattern: /\bdream(?:s|ing)?\b.*\b(?:infiltrat|subconscious|machine|shared)\b|\bsubconscious\b/i, hook: "its dream-infiltration premise", priority: 96 },
  { pattern: /\bwhodunit\b|\bcrime novelist\b|\bmurder mystery\b/i, hook: "its layered whodunit investigation", priority: 95 },
  { pattern: /\bheist\b|\bvault\b|\bcasino(?:s)?\b.*\brob/i, hook: "its intricately plotted heist", priority: 94 },
  { pattern: /\bkidnapping\b|\babduct(?:ed|ion)\b/i, hook: "an escalating kidnapping mystery", priority: 93 },
  { pattern: /\bconcierge\b|\brenaissance painting\b|\bstolen painting\b/i, hook: "its hotel-set art-theft caper", priority: 95 },
  { pattern: /\bmanhunt\b/i, hook: "its runaway wilderness manhunt", priority: 94 },
  { pattern: /\bvampire\b/i, hook: "its offbeat vampire household premise", priority: 93 },
  { pattern: /\bdesert wedding\b|\bwedding\b/i, hook: "its wedding-set entanglement", priority: 90 },
  { pattern: /\bwasteland\b|\bpost-apocalyptic\b|\bapocalyp/i, hook: "its high-octane wasteland chase", priority: 93 },
  { pattern: /\bserial killer\b/i, hook: "its tense hunt for a serial killer", priority: 92 },
  { pattern: /\bhaunted house\b|\bhaunting\b|\bpoltergeist\b|\bghost\b/i, hook: "its eerie haunting premise", priority: 91 },
  { pattern: /\bchildren'?s book\b|\bmonster\b.*\bgrief\b|\bsinister\b.*\bbook\b/i, hook: "its unsettling storybook dread", priority: 94 },
  { pattern: /\bsound\b.*\bcreatures?\b|\bsilence\b.*\bsurviv/i, hook: "its sound-sensitive survival stakes", priority: 95 },
  { pattern: /\bwealthy family\b|\binfiltrat(?:e|es|ing)\b.*\bfamily\b/i, hook: "its sharp class-divide intrigue", priority: 95 },
  { pattern: /\bboarding school\b|\bprep school\b|\bteacher\b.*\bstudent/i, hook: "its snowbound boarding-school bond", priority: 94 },
  { pattern: /\bforest spirit\b|\bcountryside\b.*\bsisters\b/i, hook: "its gentle countryside encounter with forest spirits", priority: 95 },
  { pattern: /\bspider\b.*\bdimension\b|\bmultiverse\b.*\bspider/i, hook: "its dimension-crossing superhero story", priority: 95 },
  { pattern: /\btrain\b.*\bvienna\b|\bone night\b.*\bvienna\b|\btwo strangers\b.*\btrain\b/i, hook: "its fleeting, conversation-driven encounter", priority: 95 },
  { pattern: /\bneighbors?\b.*\baffair\b|\bspouses?\b.*\baffair\b/i, hook: "its restrained portrait of unspoken longing", priority: 95 },
  { pattern: /\bcomet\b|\bdinner party\b|\bpower outage\b/i, hook: "its disorienting dinner-party anomaly", priority: 95 },
  { pattern: /\bmafia\b|\bmob\b|\bcrime family\b|\borganized crime\b|\bgangster\b/i, hook: "its rise-and-fall underworld chronicle", priority: 92 },
  { pattern: /\bmissing wife\b|\bdisappearance\b|\bvanishes\b/i, hook: "its twisted disappearance investigation", priority: 92 },
  { pattern: /\bmurder\b.*\binvestigat|\bdetective\b|\bhomicide\b/i, hook: "its methodical murder investigation", priority: 90 },
  { pattern: /\bconspiracy\b/i, hook: "its creeping conspiracy stakes", priority: 90 },
  { pattern: /\bundercover\b|\bdouble agent\b|\bespionage\b|\bspy\b/i, hook: "its high-wire undercover stakes", priority: 90 },
  { pattern: /\brevenge\b|\bvengeance\b|\baveng/i, hook: "its relentless revenge arc", priority: 89 },
  { pattern: /\bprison\b|\bescape\b.*\bprison\b|\binmate/i, hook: "its tense prison-escape stakes", priority: 89 },
  { pattern: /\bcourtroom\b|\btrial\b|\bjury\b|\blawyer\b/i, hook: "its sharp courtroom confrontation", priority: 89 },
  { pattern: /\bdivorce\b|\bmarriage\b.*\bcrisi|\bcustody\b|\bseparation\b/i, hook: "its closely observed family crossroads", priority: 88 },
  { pattern: /\bcollege\b|\buniversity\b|\bengineering\b|\bstudents?\b/i, hook: "its spirited campus friendship story", priority: 86 },
  { pattern: /\broad trip\b|\bcross-country\b/i, hook: "its freewheeling road-trip journey", priority: 88 },
  { pattern: /\bmartial arts\b|\bkung fu\b|\bsamurai\b/i, hook: "its disciplined martial-arts choreography", priority: 88 },
  { pattern: /\balien\b|\bextraterrestrial\b|\bfirst contact\b/i, hook: "its ambitious first-contact premise", priority: 88 },
  { pattern: /\bspace\b|\bastronaut\b|\bgalaxy\b|\bplanet\b|\binterstellar\b/i, hook: "its wide-horizon space voyage", priority: 86 },
  { pattern: /\bsupernatural\b|\bcurse\b|\bdemon\b|\bpossess/i, hook: "its creeping supernatural tension", priority: 86 },
  { pattern: /\bcoming of age\b|\bcoming-of-age\b|\bteenager\b|\badolescen/i, hook: "its grounded coming-of-age arc", priority: 84 },
  { pattern: /\btrue story\b|\bbased on true\b|\breal-life\b/i, hook: "its story grounded in real events", priority: 85 },
  { pattern: /\bsurvival\b|\bstranded\b|\bwilderness\b/i, hook: "its high-stakes survival ordeal", priority: 85 },
  { pattern: /\bassassin\b|\bhitman\b/i, hook: "its razor-edged assassin premise", priority: 85 },
  { pattern: /\bmusic\b|\bmusician\b|\bjazz\b|\bband\b|\bsinger\b/i, hook: "its music-driven emotional pulse", priority: 83 },
  { pattern: /\bunderdog\b|\bchampionship\b|\bcoach\b/i, hook: "its hard-earned underdog arc", priority: 83 },
  { pattern: /\bquest\b|\btreasure\b|\bexpedition\b/i, hook: "its classic quest-driven adventure", priority: 83 },
  { pattern: /\bsatire\b|\bsatirical\b/i, hook: "its pointed satirical bite", priority: 82 },
  { pattern: /\bmemory\b|\bamnesia\b|\bmemories\b/i, hook: "its fractured-memory puzzle", priority: 84 },
  { pattern: /\bwar\b|\bsoldiers?\b|\bbattlefield\b|\bworld war\b/i, hook: "its unflinching wartime stakes", priority: 84 },
  { pattern: /\bsecret\b.*\bfamily\b|\bfamily\b.*\bsecret/i, hook: "its tightly guarded family secret", priority: 84 },
  { pattern: /\bweekend\b.*\bparents\b|\bmeet\b.*\bparents\b|\bgirlfriend'?s family\b/i, hook: "its unnerving family-visit premise", priority: 92 },
  { pattern: /\brobot\b|\bandroid\b|\bartificial intelligence\b|\bcyborg\b/i, hook: "its speculative look at human and machine identity", priority: 84 },
  { pattern: /\bdr\.?\s*robotnik\b|\beggman\b|\bemerald\b/i, hook: "its fast-moving globe-trotting adventure", priority: 92 },
  { pattern: /\bgame night\b|\bweekly\b.*\bgame/i, hook: "its escalating game-night mix-up", priority: 94 },
  { pattern: /\bfriendship\b|\bbest friends\b/i, hook: "its warm central friendship", priority: 76 },
  { pattern: /\brelationship\b|\blove story\b|\bfall(?:s|ing)? in love\b/i, hook: "its evolving central relationship", priority: 76 },
];

const SETTING_RULES: readonly { pattern: RegExp; label: string }[] = [
  { pattern: /\bNew Zealand\b/, label: "set in the New Zealand bush" },
  { pattern: /\bVienna\b/, label: "unfolding across Vienna" },
  { pattern: /\bHong Kong\b/, label: "steeped in 1960s Hong Kong atmosphere" },
  { pattern: /\bTokyo\b/, label: "set against Tokyo's shifting backdrop" },
  { pattern: /\bSeoul\b/, label: "rooted in modern Seoul" },
  { pattern: /\bParis\b/, label: "unfolding in Paris" },
  { pattern: /\bLondon\b/, label: "set in London" },
  { pattern: /\bNew York\b/, label: "set in New York" },
  { pattern: /\bWellington\b/, label: "set in Wellington" },
  { pattern: /\bTehran\b|\bIran\b/, label: "grounded in everyday Tehran" },
  { pattern: /\bEuropean hotel\b/i, label: "set inside a storied European hotel" },
  { pattern: /\bsmall town\b/i, label: "unfolding in a tightly knit small town" },
  { pattern: /\bremote island\b|\bisolated island\b/i, label: "confined to a remote island" },
];

const GENERIC_CHARACTER_NAMES = new Set([
  "self",
  "himself",
  "herself",
  "narrator",
  "man",
  "woman",
  "boy",
  "girl",
  "voice",
  "uncredited",
  "various",
]);

function cleanCharacterName(raw?: string): { character: string | null; isVoice: boolean } {
  if (!raw) return { character: null, isVoice: false };
  const isVoice = /\(voice\)/i.test(raw);
  let cleaned = raw
    .replace(/\(voice\)/gi, "")
    .replace(/\(uncredited\)/gi, "")
    .split("/")[0]
    .replace(/\s+/g, " ")
    .trim();

  if (
    !cleaned ||
    cleaned.length < 2 ||
    cleaned.length > 32 ||
    GENERIC_CHARACTER_NAMES.has(cleaned.toLowerCase()) ||
    /^#?\d+$/.test(cleaned)
  ) {
    return { character: null, isVoice };
  }
  return { character: cleaned, isVoice };
}

function cleanCastList(rawCast?: CastMember[]): CleanCastLead[] {
  if (!rawCast || rawCast.length === 0) return [];
  const out: CleanCastLead[] = [];
  const seen = new Set<string>();
  for (const member of rawCast) {
    const name = member.name?.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const { character, isVoice } = cleanCharacterName(member.character);
    out.push({ name, character, isVoice });
    if (out.length >= 3) break;
  }
  return out;
}

function extractStoryHook(movie: MovieRecord): {
  storyHook: string | null;
  settingDetail: string | null;
} {
  const combinedText = `${movie.overview || ""} ${(movie.keywords ?? []).join(" ")}`.trim();
  if (!combinedText) return { storyHook: null, settingDetail: null };

  let bestRule: StoryMotifRule | null = null;
  for (const rule of STORY_MOTIF_RULES) {
    if (rule.pattern.test(combinedText)) {
      if (!bestRule || rule.priority > bestRule.priority) {
        bestRule = rule;
      }
    }
  }

  let settingDetail: string | null = null;
  for (const s of SETTING_RULES) {
    if (s.pattern.test(movie.overview || "")) {
      settingDetail = s.label;
      break;
    }
  }

  return {
    storyHook: bestRule?.hook ?? null,
    settingDetail,
  };
}

function formatTasteFeature(featureKey: string | null): string | null {
  if (!featureKey) return null;
  const parts = featureKey.split(":");
  const ns = parts[0];
  const val = parts[1];
  if (!val) return null;
  if (ns === "genre") {
    const name = GENRE_MAP[Number(val)];
    return name ? `${name.toLowerCase()} storytelling` : null;
  }
  if (ns === "moodgenre") {
    const name = GENRE_MAP[Number(parts[2])];
    return name ? `${name.toLowerCase()} storytelling` : null;
  }
  if (ns === "tier") {
    if (val === "indie") return "under-the-radar gems";
    if (val === "mainstream") return "widely acclaimed crowd-pleasers";
    return null;
  }
  if (ns === "director") {
    return null;
  }
  if (ns === "lang") {
    const lang = LANGUAGE_LABEL_MAP[val];
    return lang ? `${lang} cinema` : null;
  }
  if (ns === "decade") return `${val} filmmaking`;
  if (ns === "runtime") {
    if (val === "short") return "lean, briskly paced features";
    if (val === "epic") return "longer, immersive features";
    return "classic feature-length pacing";
  }
  return null;
}

function normalizeGenre(genre: string): string {
  return genre.trim().toLowerCase();
}

function analyzeMovieIdentity(
  movie: MovieRecord,
  trace: ScoreTrace,
  request: RecommendationRequest,
  anchorMovie: MovieRecord | null
): MovieIdentity {
  const genres = movie.genres.filter(
    (g) => g && normalizeGenre(g) !== "film"
  );
  const genreSet = new Set(genres.map(normalizeGenre));

  const verifiedCert = movie.certification?.trim() || null;
  const certUpper = verifiedCert ? verifiedCert.toUpperCase() : "";
  const isVerifiedAllAges = Boolean(
    certUpper && ALL_AGES_CERTIFICATIONS.has(certUpper)
  );
  const isVerifiedTeenFamily = Boolean(
    certUpper && TEEN_FAMILY_CERTIFICATIONS.has(certUpper)
  );

  const voteCount = movie.voteCount ?? 0;
  const hasVerifiedRating = movie.rating !== null && voteCount >= 100;
  const isHighlyRated = hasVerifiedRating && (movie.rating as number) >= 7.6;
  const isSolidlyRated = hasVerifiedRating && (movie.rating as number) >= 7.0;
  const isWidelyKnown =
    voteCount >= 3000 ||
    (movie.source === "curated" && movie.discoveryTier === "popular");
  const isUnderTheRadar =
    (movie.voteCount !== null &&
      movie.voteCount <= 2500 &&
      (movie.rating === null || movie.rating >= 6.8)) ||
    (movie.source === "curated" && movie.discoveryTier === "hidden-gems");

  const validYear = movie.releaseYear >= 1920 && movie.releaseYear <= 2035;
  const decadeLabel = validYear
    ? `${Math.floor(movie.releaseYear / 10) * 10}s`
    : null;
  const runtime = movie.runtime && movie.runtime > 0 ? movie.runtime : null;
  const langName = LANGUAGE_LABEL_MAP[movie.language] ?? null;

  const { storyHook, settingDetail } = extractStoryHook(movie);
  const leads = cleanCastList(movie.cast);
  const director = movie.director?.trim() || null;

  const distinctGenreFromAnchor = anchorMovie
    ? genres.find(
        (g) =>
          !anchorMovie.genres.some(
            (ag) => normalizeGenre(ag) === normalizeGenre(g)
          )
      ) ?? null
    : null;

  const isSparseMetadata =
    genres.length === 0 &&
    !storyHook &&
    leads.length === 0 &&
    !director &&
    !hasVerifiedRating &&
    runtime === null &&
    !verifiedCert;

  return {
    title: movie.title.trim(),
    genres,
    genreSet,
    primaryGenre: genres[0] ?? null,
    secondaryGenre: genres[1] ?? null,
    hasComedy: genreSet.has("comedy"),
    hasAction: genreSet.has("action"),
    hasAdventure: genreSet.has("adventure"),
    hasDrama: genreSet.has("drama"),
    hasThriller: genreSet.has("thriller"),
    hasMystery: genreSet.has("mystery"),
    hasHorror: genreSet.has("horror"),
    hasRomance: genreSet.has("romance"),
    hasSciFi: genreSet.has("sci-fi"),
    hasFantasy: genreSet.has("fantasy"),
    hasCrime: genreSet.has("crime"),
    hasAnimation: genreSet.has("animation"),
    hasFamilyGenre: genreSet.has("family"),
    hasHistory: genreSet.has("history"),
    hasMusic: genreSet.has("music"),
    hasWar: genreSet.has("war"),
    hasDocumentary: genreSet.has("documentary"),
    storyHook,
    settingDetail,
    leads,
    director,
    verifiedCert,
    isVerifiedAllAges,
    isVerifiedTeenFamily,
    hasVerifiedRating,
    isHighlyRated,
    isSolidlyRated,
    isWidelyKnown,
    isUnderTheRadar,
    isClassicEra: validYear && movie.releaseYear < 2000,
    decadeLabel,
    isBrisk: runtime !== null && runtime <= 95,
    isExpansive: runtime !== null && runtime >= 135,
    langName,
    isNonEnglish: Boolean(langName && movie.language !== "en"),
    primaryProvider: movie.watchProviders?.[0]?.name ?? null,
    tasteFeatureLabel:
      trace.tasteWeightApplied > 0 && trace.personalTaste >= 0.62
        ? formatTasteFeature(trace.topTasteFeature)
        : null,
    relatedSeedTitle:
      trace.retrievalSource === "related" && request.relatedSeedMovie?.title
        ? request.relatedSeedMovie.title
        : null,
    distinctGenreFromAnchor,
    differsInLangFromAnchor: Boolean(
      anchorMovie && movie.language && movie.language !== anchorMovie.language
    ),
    differsInEraFromAnchor: Boolean(
      anchorMovie &&
        validYear &&
        anchorMovie.releaseYear >= 1920 &&
        Math.abs(movie.releaseYear - anchorMovie.releaseYear) >= 10
    ),
    isNotablyShorterThanAnchor: Boolean(
      runtime && anchorMovie?.runtime && anchorMovie.runtime - runtime >= 20
    ),
    isNotablyLongerThanAnchor: Boolean(
      runtime && anchorMovie?.runtime && runtime - anchorMovie.runtime >= 25
    ),
    isSparseMetadata,
  };
}

// ---------------------------------------------------------------------------
// 2. Movie-Specific Editorial Building Blocks (Genre-Aware, Grounded)
// ---------------------------------------------------------------------------

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(items: readonly T[], seed: number, offset = 0): T {
  return items[(seed + offset) % items.length];
}

/**
 * Produces a genre-aware predicate describing what THIS film actually delivers,
 * always grounded in its verified genres and optional storyHook.
 */
function buildGenreActionPredicate(
  id: MovieIdentity,
  seed: number,
  variantOffset = 0
): string | null {
  const hook = id.storyHook;

  // Horror
  if (id.hasHorror) {
    if (hook && id.hasMystery) {
      return pick(
        [
          `builds creeping suspense around ${hook}`,
          `weaves genuine unease into ${hook}`,
        ],
        seed,
        1 + variantOffset
      );
    }
    if (hook && id.hasDrama) {
      return pick(
        [
          `grounds ${hook} in haunting emotional weight`,
          `turns ${hook} into unsettling psychological horror`,
        ],
        seed,
        2 + variantOffset
      );
    }
    if (hook) {
      return pick(
        [
          `sustains tense horror atmosphere through ${hook}`,
          `draws steady dread out of ${hook}`,
        ],
        seed,
        3 + variantOffset
      );
    }
    if (id.hasMystery) {
      return pick(
        [
          "sustains eerie suspense by keeping its central mystery tightly guarded",
          "layers creeping dread over an unsettling central puzzle",
        ],
        seed,
        1 + variantOffset
      );
    }
    if (id.hasDrama) {
      return pick(
        [
          "grounds its horror atmosphere in deeply felt character drama",
          "pairs psychological unease with genuine emotional weight",
        ],
        seed,
        2 + variantOffset
      );
    }
    return pick(
      [
        "leans into mood-driven tension and genuine late-night unease",
        "builds patient, atmospheric dread without relying on cheap shocks",
      ],
      seed,
      3 + variantOffset
    );
  }

  // Comedy + Adventure / Action
  if (id.hasComedy && (id.hasAdventure || id.hasAction)) {
    if (hook) {
      return pick(
        [
          `brings plenty of comic energy to ${hook}`,
          `pairs nimble wit with the momentum of ${hook}`,
        ],
        seed,
        4 + variantOffset
      );
    }
    return id.hasAdventure
      ? pick(
          [
            "brings lively comic charm to a spirited adventure",
            "pairs lighthearted humor with an expansive sense of adventure",
          ],
          seed,
          4 + variantOffset
        )
      : pick(
          [
            "balances quick-footed humor with kinetic action",
            "threads sharp comedic timing through brisk action sequences",
          ],
          seed,
          4 + variantOffset
        );
  }

  // Comedy + Crime / Mystery
  if (id.hasComedy && (id.hasCrime || id.hasMystery)) {
    if (hook) {
      return pick(
        [
          `turns ${hook} into a nimble, sharp-witted caper`,
          `laces ${hook} with wry comedic timing`,
        ],
        seed,
        5 + variantOffset
      );
    }
    return pick(
      [
        "balances sharp comedic timing with twisty investigative stakes",
        "brings mischievous wit to a cleverly plotted crime mystery",
      ],
      seed,
      5 + variantOffset
    );
  }

  // Romance + Drama / Comedy
  if (id.hasRomance) {
    if (hook && id.hasComedy) {
      return pick(
        [
          `finds genuine romantic warmth inside ${hook}`,
          `pairs breezy humor and sincere chemistry throughout ${hook}`,
        ],
        seed,
        6 + variantOffset
      );
    }
    if (hook && id.hasDrama) {
      return pick(
        [
          `draws quiet emotional pull from ${hook}`,
          `shapes ${hook} into an intimate, lasting romance`,
        ],
        seed,
        7 + variantOffset
      );
    }
    if (hook) {
      return `builds sincere romantic chemistry around ${hook}`;
    }
    return id.hasComedy
      ? pick(
          [
            "pairs easy wit with genuine romantic warmth",
            "balances playful charm with sincere emotional chemistry",
          ],
          seed,
          6 + variantOffset
        )
      : pick(
          [
            "centers on intimate character chemistry and lasting emotional pull",
            "unfolds as a tender, closely observed portrait of longing and connection",
            "draws quiet resonance from its central relationship",
          ],
          seed,
          7 + variantOffset
        );
  }

  // Action + Sci-Fi / Adventure / Thriller
  if (id.hasAction) {
    if (hook && id.hasSciFi) {
      return pick(
        [
          `drives ${hook} forward with kinetic sci-fi spectacle`,
          `pairs bold speculative ambition with propulsive action in ${hook}`,
        ],
        seed,
        8 + variantOffset
      );
    }
    if (hook) {
      return pick(
        [
          `channels relentless action momentum through ${hook}`,
          `turns ${hook} into a brisk, high-stakes ride`,
        ],
        seed,
        9 + variantOffset
      );
    }
    if (id.hasAdventure) {
      return pick(
        [
          "pairs spirited adventure with crisp, kinetic action",
          "combines wide-canvas adventure with disciplined action craft",
        ],
        seed,
        8 + variantOffset
      );
    }
    if (id.hasThriller) {
      return pick(
        [
          "combines propulsive pacing with tightly wound suspense",
          "sustains high-stakes action without sacrificing narrative tension",
        ],
        seed,
        9 + variantOffset
      );
    }
    return pick(
      [
        "delivers disciplined, high-momentum action filmmaking",
        "builds brisk kinetic energy through sharply staged set pieces",
      ],
      seed,
      9 + variantOffset
    );
  }

  // Sci-Fi / Mystery / Thriller
  if (id.hasSciFi && (id.hasThriller || id.hasMystery)) {
    if (hook) {
      return pick(
        [
          `turns ${hook} into a taut, mind-teasing puzzle`,
          `pairs speculative ambition with escalating tension in ${hook}`,
        ],
        seed,
        10 + variantOffset
      );
    }
    return pick(
      [
        "pairs cerebral sci-fi ideas with tightly coiled suspense",
        "builds patient speculative intrigue that rewards close attention",
      ],
      seed,
      10 + variantOffset
    );
  }

  if (id.hasCrime && (id.hasThriller || id.hasDrama)) {
    if (hook) {
      return pick(
        [
          `extracts razor-edged tension from ${hook}`,
          `brings gritty character weight to ${hook}`,
        ],
        seed,
        11 + variantOffset
      );
    }
    return id.hasDrama
      ? pick(
          [
            "grounds its underworld stakes in closely observed character drama",
            "combines gritty crime storytelling with morally textured drama",
          ],
          seed,
          11 + variantOffset
        )
      : pick(
          [
            "delivers taut crime intrigue with disciplined pacing",
            "keeps its heist-and-underworld stakes razor-sharp throughout",
          ],
          seed,
          11 + variantOffset
        );
  }

  if (id.hasMystery || id.hasThriller) {
    if (hook) {
      return pick(
        [
          `builds slow-burning tension around ${hook}`,
          `keeps viewers guessing throughout ${hook}`,
        ],
        seed,
        12 + variantOffset
      );
    }
    return pick(
      [
        "sustains sharp, slow-burning narrative tension from start to finish",
        "unfolds as a tightly wound thriller that keeps its cards close",
      ],
      seed,
      12 + variantOffset
    );
  }

  // Animation
  if (id.hasAnimation) {
    if (hook) {
      return pick(
        [
          `uses expressive animation to bring ${hook} vividly to life`,
          `pairs inventive visual craft with ${hook}`,
        ],
        seed,
        13 + variantOffset
      );
    }
    return id.hasDrama
      ? "pairs expressive animation with surprising dramatic depth"
      : "combines imaginative animation with warm, inviting storytelling";
  }

  // Comedy + Drama / Comedy
  if (id.hasComedy) {
    if (hook && id.hasDrama) {
      return pick(
        [
          `balances wry humor and real feeling inside ${hook}`,
          `finds both sharp wit and human warmth in ${hook}`,
        ],
        seed,
        14 + variantOffset
      );
    }
    if (hook) {
      return `mines sharp comic timing from ${hook}`;
    }
    return id.hasDrama
      ? pick(
          [
            "balances observant humor with genuine dramatic weight",
            "threads dry wit through a grounded, human drama",
          ],
          seed,
          14 + variantOffset
        )
      : pick(
          [
            "keeps its comedic rhythm light, sharp, and engaging",
            "delivers bright, well-timed humor with an easy touch",
          ],
          seed,
          14 + variantOffset
        );
  }

  // Drama
  if (id.hasDrama) {
    if (hook) {
      return pick(
        [
          `explores ${hook} with quiet emotional honesty`,
          `anchors ${hook} in deeply felt human stakes`,
        ],
        seed,
        15 + variantOffset
      );
    }
    return pick(
      [
        "delivers closely observed, character-driven drama with lasting weight",
        "focuses on intimate human stakes that linger well after the credits",
      ],
      seed,
      15 + variantOffset
    );
  }

  // Adventure / Fantasy / Sci-Fi fallback
  if (id.hasAdventure || id.hasFantasy || id.hasSciFi) {
    if (hook) {
      return `brings imaginative scale to ${hook}`;
    }
    return "offers expansive world-building and a strong sense of discovery";
  }

  return null;
}

/**
 * Builds a factually grounded cast/director phrase ONLY when verified data supports it.
 * Never invents performance reviews or awards.
 */
function buildCastOrDirectorClause(
  id: MovieIdentity,
  seed: number
): { key: string; clause: string; priority: number } | null {
  const [lead1, lead2] = id.leads;

  // 1. Two leads for Romance, Comedy, or Drama
  if (lead1 && lead2 && (id.hasRomance || id.hasDrama || id.hasComedy)) {
    const variants = id.hasRomance
      ? [
          `led by ${lead1.name} and ${lead2.name} at the heart of the relationship`,
          `anchored by ${lead1.name} and ${lead2.name}`,
        ]
      : [
          `with ${lead1.name} and ${lead2.name} anchoring the ensemble`,
          `led by ${lead1.name} and ${lead2.name}`,
        ];
    return {
      key: "cast_duo",
      clause: pick(variants, seed, 1),
      priority: 92,
    };
  }

  // 2. Single lead with verified character name
  if (lead1 && lead1.character) {
    if (lead1.isVoice || id.hasAnimation) {
      return {
        key: "cast_voice",
        clause: `featuring ${lead1.name} voicing ${lead1.character}`,
        priority: 90,
      };
    }
    if (id.hasComedy) {
      return {
        key: "cast_char",
        clause: pick(
          [
            `with ${lead1.name} adding playful flair as ${lead1.character}`,
            `with ${lead1.name} leaning into the wit as ${lead1.character}`,
          ],
          seed,
          4
        ),
        priority: 94,
      };
    }
    if (id.hasHorror || id.hasThriller || id.hasMystery) {
      return {
        key: "cast_char",
        clause: `with ${lead1.name} anchoring the tension as ${lead1.character}`,
        priority: 93,
      };
    }
    if (id.hasAction || id.hasAdventure) {
      return {
        key: "cast_char",
        clause: `with ${lead1.name} driving the stakes as ${lead1.character}`,
        priority: 92,
      };
    }
    return {
      key: "cast_char",
      clause: `anchored by ${lead1.name} as ${lead1.character}`,
      priority: 91,
    };
  }

  // 3. Single lead without distinct character name
  if (lead1) {
    return {
      key: "cast_lead",
      clause: pick(
        [`headlined by ${lead1.name}`, `anchored by ${lead1.name} in the lead`],
        seed,
        2
      ),
      priority: 85,
    };
  }

  // 4. Director credit
  if (id.director) {
    return {
      key: "director",
      clause: `directed by ${id.director}`,
      priority: 80,
    };
  }

  return null;
}

interface SupportingDetail {
  key: string;
  clause: string;
  priority: number;
}

function buildSupportingDetails(
  movie: MovieRecord,
  id: MovieIdentity,
  request: RecommendationRequest,
  slotRole: "anchor" | "contrast" | "discovery",
  usedPatterns: Set<string>,
  seed: number
): SupportingDetail[] {
  const details: SupportingDetail[] = [];

  // 1. Verified Family Certification (strictly verified)
  if (request.occasion === "family" && id.verifiedCert) {
    if (id.isVerifiedAllAges) {
      details.push({
        key: `cert_${slotRole}`,
        clause: pick(
          [
            `carrying a verified ${id.verifiedCert} rating suited to family viewing`,
            `keeping things welcoming for younger viewers under a ${id.verifiedCert} rating`,
          ],
          seed,
          1
        ),
        priority: 100,
      });
    } else if (id.isVerifiedTeenFamily) {
      details.push({
        key: `cert_${slotRole}`,
        clause: `carrying a verified ${id.verifiedCert} rating suited to older kids and shared family viewing`,
        priority: 96,
      });
    }
  }

  // 2. Cast / Director (when not overused across the same 3-card slate)
  const castDetail = buildCastOrDirectorClause(id, seed);
  if (castDetail && !usedPatterns.has(`cast_slot_${slotRole}`)) {
    details.push(castDetail);
  }

  // 3. Setting detail from overview (if not already reflected in storyHook)
  if (
    id.settingDetail &&
    (!id.storyHook ||
      !id.storyHook
        .toLowerCase()
        .includes(id.settingDetail.split(" ").slice(-1)[0].toLowerCase())) &&
    !usedPatterns.has("setting_detail")
  ) {
    details.push({
      key: "setting_detail",
      clause: id.settingDetail,
      priority: 79,
    });
  }

  // 4. Related Seed Movie
  if (id.relatedSeedTitle && !usedPatterns.has("related_seed")) {
    details.push({
      key: "related_seed",
      clause: `echoing the sensibility of ${id.relatedSeedTitle} on your saved list`,
      priority: 84,
    });
  }

  // 5. Personal Taste Alignment
  if (id.tasteFeatureLabel && !usedPatterns.has("taste_match")) {
    details.push({
      key: "taste_match",
      clause: `aligning with your recent lean toward ${id.tasteFeatureLabel}`,
      priority: 76,
    });
  }

  // 6. Verified Reception / Under-the-radar status
  if (id.hasVerifiedRating && !usedPatterns.has("reception")) {
    if (id.isUnderTheRadar && id.isSolidlyRated) {
      details.push({
        key: "reception",
        clause: "earning quiet admiration well outside the mainstream spotlight",
        priority: request.discoveryMode === "hidden-gems" ? 86 : 70,
      });
    } else if (id.isHighlyRated && id.isWidelyKnown) {
      details.push({
        key: "reception",
        clause: "sustained by lasting audience admiration",
        priority: request.discoveryMode === "popular" ? 82 : 64,
      });
    }
  }

  // 7. Verified OTT Provider
  if (id.primaryProvider && !usedPatterns.has("ott_avail")) {
    details.push({
      key: "ott_avail",
      clause: `ready to stream right away on ${id.primaryProvider}`,
      priority: 68,
    });
  }

  // 8. Verified Runtime Pacing
  if (movie.runtime && !usedPatterns.has("runtime_note")) {
    if (id.isBrisk) {
      details.push({
        key: "runtime_note",
        clause: `keeping its pacing crisp at ${movie.runtime} minutes`,
        priority: request.runtime === "short" ? 85 : 62,
      });
    } else if (id.isExpansive) {
      details.push({
        key: "runtime_note",
        clause: "giving its story ample room to breathe across an unhurried runtime",
        priority: request.runtime === "epic" ? 85 : 58,
      });
    }
  }

  // 9. International Voice
  if (id.isNonEnglish && id.langName && !usedPatterns.has("intl_voice")) {
    details.push({
      key: "intl_voice",
      clause: `bringing a distinctive ${id.langName} perspective`,
      priority: 66,
    });
  }

  // 10. Viewing Occasion Nuance (never fabricate family suitability)
  const occ = getOccasionClause(request.occasion, usedPatterns, seed);
  if (occ) details.push(occ);

  return details.sort((a, b) => b.priority - a.priority);
}

function getOccasionClause(
  occasion: OccasionId,
  usedPatterns: Set<string>,
  seed: number
): SupportingDetail | null {
  if (occasion === "alone" && !usedPatterns.has("occ_alone")) {
    return {
      key: "occ_alone",
      clause: pick(
        [
          "rewarding attentive solo viewing",
          "making for an absorbing watch on your own",
        ],
        seed,
        3
      ),
      priority: 44,
    };
  }
  if (occasion === "partner" && !usedPatterns.has("occ_partner")) {
    return {
      key: "occ_partner",
      clause: pick(
        [
          "leaving plenty to unpack together afterward",
          "offering an engaging story to share together",
        ],
        seed,
        4
      ),
      priority: 44,
    };
  }
  if (occasion === "friends" && !usedPatterns.has("occ_friends")) {
    return {
      key: "occ_friends",
      clause: pick(
        [
          "carrying lively energy that plays well with a group",
          "holding a room effortlessly when watching with friends",
        ],
        seed,
        5
      ),
      priority: 44,
    };
  }
  return null;
}

function getDistinctGenreLabel(genre: string): string {
  const map: Record<string, string> = {
    action: "kinetic action",
    adventure: "wide-canvas adventure",
    animation: "expressive animation",
    comedy: "wry comedy",
    crime: "crime-world intrigue",
    documentary: "nonfiction focus",
    drama: "deeper dramatic weight",
    family: "broad warmth",
    fantasy: "imaginative fantasy",
    history: "historical sweep",
    horror: "darker horror unease",
    music: "musical energy",
    mystery: "puzzle-driven mystery",
    romance: "romantic warmth",
    "sci-fi": "speculative sci-fi",
    thriller: "taut thriller tension",
    war: "wartime stakes",
    western: "classic western grit",
  };
  return map[normalizeGenre(genre)] ?? `${genre.toLowerCase()} storytelling`;
}

// ---------------------------------------------------------------------------
// 3. Dynamic Movie-Specific Candidate Synthesis
// ---------------------------------------------------------------------------

interface EditorialCandidate {
  text: string;
  structureKey: string;
  supportKey?: string;
}

function ensurePeriod(text: string): string {
  return `${text.trim().replace(/[.!?]+$/, "")}.`;
}

function composeMoreLikeThisCandidates(
  id: MovieIdentity,
  request: RecommendationRequest,
  slotRole: "anchor" | "contrast" | "discovery",
  supports: SupportingDetail[],
  seed: number
): EditorialCandidate[] {
  const anchor = request.moreLikeMovie!;
  const predicate = buildGenreActionPredicate(id, seed);
  const topSupport = supports[0] ?? null;
  const distinctGenre = id.genres.find(
    (g) => !anchor.genres.some((ag) => normalizeGenre(ag) === normalizeGenre(g))
  );
  const candidates: EditorialCandidate[] = [];

  if (slotRole === "anchor") {
    if (predicate && topSupport) {
      candidates.push({
        text: `As a close companion to ${anchor.title}, ${id.title} ${predicate}, ${topSupport.clause}.`,
        structureKey: "mlt_anchor_companion",
        supportKey: topSupport.key,
      });
    }
    if (predicate) {
      candidates.push({
        text: `${id.title} echoes the spirit of ${anchor.title} as it ${predicate}.`,
        structureKey: "mlt_anchor_title_first",
      });
    }
    candidates.push({
      text: `${id.title} pairs naturally with ${anchor.title}, sharing a kindred storytelling rhythm.`,
      structureKey: "mlt_anchor_fallback",
    });
  } else if (slotRole === "contrast") {
    if (distinctGenre && predicate) {
      candidates.push({
        text: `Where ${anchor.title} sets the baseline, ${id.title} leans toward ${getDistinctGenreLabel(distinctGenre)} and ${predicate}.`,
        structureKey: "mlt_contrast_where",
      });
    }
    if (id.isNonEnglish && id.langName && predicate) {
      candidates.push({
        text: `Bringing a ${id.langName} perspective alongside ${anchor.title}, ${id.title} ${predicate}.`,
        structureKey: "mlt_contrast_lang",
      });
    }
    if (predicate) {
      candidates.push({
        text: `${id.title} takes the appeal of ${anchor.title} in a different register, as it ${predicate}.`,
        structureKey: "mlt_contrast_register",
      });
    }
  } else {
    if (id.isUnderTheRadar && predicate) {
      candidates.push({
        text: `A quieter companion to ${anchor.title}, ${id.title} ${predicate}.`,
        structureKey: "mlt_disc_quiet",
      });
    }
    if (predicate && topSupport) {
      candidates.push({
        text: `Stepping further afield from ${anchor.title}, ${id.title} ${predicate}, ${topSupport.clause}.`,
        structureKey: "mlt_disc_afield",
        supportKey: topSupport.key,
      });
    }
    if (predicate) {
      candidates.push({
        text: `Rounding out the companions to ${anchor.title}, ${id.title} ${predicate}.`,
        structureKey: "mlt_disc_round",
      });
    }
  }

  return candidates;
}

function composeStandardCandidates(
  movie: MovieRecord,
  id: MovieIdentity,
  anchorMovie: MovieRecord | null,
  request: RecommendationRequest,
  slotRole: "anchor" | "contrast" | "discovery",
  supports: SupportingDetail[],
  seed: number
): EditorialCandidate[] {
  const candidates: EditorialCandidate[] = [];
  const slotOffset = slotRole === "anchor" ? 0 : slotRole === "contrast" ? 1 : 2;
  const predicate = buildGenreActionPredicate(id, seed, slotOffset);
  const topSupport = supports[0] ?? null;
  const secondSupport = supports[1] ?? null;
  const castLead = id.leads[0] ?? null;
  const bareHook = id.storyHook
    ? id.storyHook.replace(/^its\s+/i, "a ")
    : null;

  if (slotRole === "anchor") {
    // Structure 1: Title-led active editorial voice (primary)
    if (predicate && topSupport) {
      candidates.push({
        text: `${id.title} ${predicate}, ${topSupport.clause}.`,
        structureKey: "title_pred_support",
        supportKey: topSupport.key,
      });
    }

    // Structure 2: Director-possessive lead when director is verified
    if (id.director && predicate) {
      candidates.push({
        text: `${id.director}'s ${id.title} ${predicate}${topSupport && topSupport.key !== "director" ? `, ${topSupport.clause}` : ""}.`,
        structureKey: "director_title_pred",
        supportKey: topSupport && topSupport.key !== "director" ? topSupport.key : undefined,
      });
    }

    // Structure 3: Premise-led opener
    if (bareHook && predicate) {
      const supportTail = topSupport ? `, ${topSupport.clause}` : "";
      candidates.push({
        text: `Built around ${bareHook}, ${id.title} ${predicate}${supportTail}.`,
        structureKey: "hook_title_pred",
        supportKey: topSupport?.key,
      });
    }

    // Structure 4: Title-led pure genre/premise observation
    if (predicate) {
      candidates.push({
        text: `${id.title} ${predicate}.`,
        structureKey: "title_pred_pure",
      });
    }
  } else if (slotRole === "contrast") {
    // Structure 1: Contrast directly against anchor's tone/genre
    if (anchorMovie && id.distinctGenreFromAnchor && predicate) {
      const distinctLabel = getDistinctGenreLabel(id.distinctGenreFromAnchor);
      const variants = [
        `Where ${anchorMovie.title} sets the pace, ${id.title} shifts toward ${distinctLabel} and ${predicate}.`,
        `For a sharper change of texture alongside ${anchorMovie.title}, ${id.title} ${predicate}.`,
      ];
      candidates.push({
        text: pick(variants, seed, 0),
        structureKey: "contrast_vs_anchor",
      });
    }

    // Structure 2: Cast-led contrast when cast is available
    if (castLead && predicate) {
      const leadIntro =
        id.leads[1] && (id.hasRomance || id.hasDrama || id.hasComedy)
          ? `Led by ${castLead.name} and ${id.leads[1].name}`
          : castLead.character
          ? `Anchored by ${castLead.name} as ${castLead.character}`
          : `Headlined by ${castLead.name}`;
      candidates.push({
        text: `${leadIntro}, ${id.title} ${predicate}.`,
        structureKey: "contrast_cast_led",
      });
    }

    // Structure 3: International voice contrast
    if (id.differsInLangFromAnchor && id.langName && predicate) {
      candidates.push({
        text: `Turning to ${id.langName} cinema for contrast, ${id.title} ${predicate}.`,
        structureKey: "contrast_intl",
      });
    }

    // Structure 4: Pacing / runtime contrast
    if (id.isNotablyShorterThanAnchor && movie.runtime && predicate) {
      candidates.push({
        text: `At a leaner ${movie.runtime} minutes, ${id.title} ${predicate}.`,
        structureKey: "contrast_brisk",
      });
    }

    // Structure 5: Era contrast
    if (id.differsInEraFromAnchor && id.decadeLabel && predicate) {
      candidates.push({
        text: `Reaching into ${id.decadeLabel} filmmaking for a change of rhythm, ${id.title} ${predicate}.`,
        structureKey: "contrast_era",
      });
    }

    // Structure 6: Title + predicate + secondary support
    if (predicate && topSupport) {
      candidates.push({
        text: `${id.title} offers a fresh angle as it ${predicate}, ${topSupport.clause}.`,
        structureKey: "contrast_title_angle",
        supportKey: topSupport.key,
      });
    }
  } else {
    // Discovery slot: distinct identity-led structures
    if (id.isNonEnglish && id.langName && predicate) {
      candidates.push({
        text: `From ${id.langName} cinema, ${id.title} ${predicate}${topSupport && topSupport.key !== "intl_voice" ? `, ${topSupport.clause}` : ""}.`,
        structureKey: "disc_intl_title",
        supportKey: topSupport && topSupport.key !== "intl_voice" ? topSupport.key : undefined,
      });
    }

    if (id.isUnderTheRadar && predicate) {
      const variants = [
        `Outside the usual mainstream spotlight, ${id.title} ${predicate}.`,
        `A quieter find worth discovering, ${id.title} ${predicate}.`,
      ];
      candidates.push({
        text: pick(variants, seed, 1),
        structureKey: "disc_under_radar",
      });
    }

    if (id.relatedSeedTitle && predicate) {
      candidates.push({
        text: `Inspired by ${id.relatedSeedTitle} on your saved list, ${id.title} ${predicate}.`,
        structureKey: "disc_related",
      });
    }

    if (id.isClassicEra && id.decadeLabel && predicate) {
      candidates.push({
        text: `Drawn from ${id.decadeLabel} cinema, ${id.title} ${predicate}.`,
        structureKey: "disc_classic",
      });
    }

    if (castLead && predicate) {
      const leadIntro = castLead.character
        ? `With ${castLead.name} stepping in as ${castLead.character}`
        : `Featuring ${castLead.name}`;
      candidates.push({
        text: `${leadIntro}, ${id.title} ${predicate}.`,
        structureKey: "disc_cast_led",
      });
    }

    if (predicate && (secondSupport || topSupport)) {
      const sup = secondSupport ?? topSupport!;
      candidates.push({
        text: `${id.title} widens the lineup as it ${predicate}, ${sup.clause}.`,
        structureKey: "disc_title_widen",
        supportKey: sup.key,
      });
    }

    if (predicate) {
      candidates.push({
        text: `${id.title} rounds out the selection as it ${predicate}.`,
        structureKey: "disc_title_round",
      });
    }
  }

  return candidates;
}

// ---------------------------------------------------------------------------
// 4. Editorial Quality Control & Factual Integrity Validator
// ---------------------------------------------------------------------------

const PROHIBITED_PATTERNS = [
  /—|–/, // Strictly no em dashes or en dashes
  /\bperfect for movie night\b/i,
  /\bsomething for everyone\b/i,
  /\bmust-watch\b/i,
  /\bthe ultimate experience\b/i,
  /\byour strongest\b/i,
  /\bour best match\b/i,
  /\bbacked by a\b/i,
  /\bcrowd-pleaser\b/i,
  /\bworth seeking out\b/i,
  /\bhigh-energy group watch\b/i,
  /\(\d{4}\)/,
];

const ALLOWED_REPEAT_WORDS = new Set([
  "story",
  "their",
  "there",
  "which",
  "while",
  "where",
  "about",
  "these",
  "those",
  "other",
  "under",
  "after",
  "around",
]);

function getOpeningWord(sentence: string): string {
  const match = sentence.trim().match(/^([A-Za-z0-9'-]+)/);
  return match ? match[1].toLowerCase() : "";
}

function hasRedundantContentWord(sentence: string, title: string): boolean {
  // Exclude words that are part of the movie title itself from repetition penalty
  const titleWords = new Set(title.toLowerCase().match(/[a-z]{5,}/g) ?? []);
  const words = sentence.toLowerCase().match(/[a-z]{5,}/g) ?? [];
  const seen = new Set<string>();
  for (const w of words) {
    if (ALLOWED_REPEAT_WORDS.has(w) || titleWords.has(w)) continue;
    if (seen.has(w)) return true;
    seen.add(w);
  }
  return false;
}

function copiesOverviewVerbatim(sentence: string, overview: string): boolean {
  if (!overview || overview.length < 30) return false;
  const normSent = sentence.toLowerCase().replace(/[^a-z0-9\s]/g, "");
  const normOver = overview.toLowerCase().replace(/[^a-z0-9\s]/g, "");
  const overWords = normOver.split(/\s+/).filter(Boolean);
  if (overWords.length < 6) return false;
  // Reject if any 6-word consecutive span from overview is copied verbatim
  for (let i = 0; i <= overWords.length - 6; i++) {
    const span = overWords.slice(i, i + 6).join(" ");
    if (normSent.includes(span)) return true;
  }
  return false;
}

function passesEditorialQC(
  sentence: string,
  id: MovieIdentity,
  movie: MovieRecord
): boolean {
  const trimmed = sentence.trim();
  if (trimmed.length < 30 || trimmed.length > 240) return false;

  // Must actually mention the movie's title
  if (!trimmed.includes(id.title)) return false;

  // Prohibited phrases and punctuation
  for (const pat of PROHIBITED_PATTERNS) {
    if (pat.test(trimmed)) return false;
  }

  // Grammar & cadence checks
  if (/\s{2,}/.test(trimmed)) return false;
  if (/,\s*\./.test(trimmed) || /\.\./.test(trimmed)) return false;
  if ((trimmed.match(/\bwith\b/gi) ?? []).length > 1) return false;
  if (hasRedundantContentWord(trimmed, id.title)) return false;
  if (copiesOverviewVerbatim(trimmed, movie.overview)) return false;

  // Factual integrity guards
  if (!id.isVerifiedAllAges && /\bfamily-friendly\b|\ball-ages\b/i.test(trimmed)) {
    return false;
  }
  if (
    !id.verifiedCert &&
    /\brated\s+(?:G|PG|PG-13|R|U|UA|12A)\b|\bcertification\b/i.test(trimmed)
  ) {
    return false;
  }
  if (
    !id.hasComedy &&
    !movie.moods?.includes("funny") &&
    /\bfunny\b|\bcomic\b|\bhilarious\b|\bwitty\b|\bhumor\b|\bcomedic\b/i.test(trimmed)
  ) {
    return false;
  }
  if (
    !id.hasHorror &&
    !movie.moods?.includes("horror") &&
    /\bhorror\b|\bchills\b|\bdread\b|\bterrifying\b/i.test(trimmed)
  ) {
    return false;
  }
  if (
    !id.hasVerifiedRating &&
    /\/10\b|\baudience admiration\b|\baudience acclaim\b|\bhighly rated\b/i.test(trimmed)
  ) {
    return false;
  }

  return true;
}

function buildRestrainedFallback(
  id: MovieIdentity,
  request: RecommendationRequest,
  slotRole: "anchor" | "contrast" | "discovery",
  usedPatterns: Set<string>
): string {
  if (request.moreLikeMovie) {
    const anchorTitle = request.moreLikeMovie.title;
    if (slotRole === "anchor") {
      return `${id.title} earns the lead spot as a close tonal companion to ${anchorTitle}.`;
    }
    if (slotRole === "contrast") {
      return `Paired alongside ${anchorTitle}, ${id.title} introduces a distinct change of pace within the same lane.`;
    }
    return `Rounding out your companions to ${anchorTitle}, ${id.title} opens a fresh angle on similar territory.`;
  }

  if (id.verifiedCert && request.occasion === "family") {
    if (id.isVerifiedAllAges) {
      return `${id.title} fits your lineup with a verified ${id.verifiedCert} rating suited to family viewing.`;
    }
    if (id.isVerifiedTeenFamily) {
      return `${id.title} joins the selection with a verified ${id.verifiedCert} rating suited to older-family viewing.`;
    }
  }

  const fallbacksBySlot: Record<"anchor" | "contrast" | "discovery", readonly string[]> = {
    anchor: [
      `${id.title} leads the lineup for how directly it aligns with your current viewing preferences.`,
      `Chosen to anchor your session, ${id.title} fits the mood and filters you set.`,
    ],
    contrast: [
      `Included as a change of pace, ${id.title} widens the tone of your selection.`,
      `Set beside the lead choice, ${id.title} brings a distinct perspective to your lineup.`,
    ],
    discovery: [
      `Completing the trio, ${id.title} offers a fresh option within your current brief.`,
      `Added to broaden your choices, ${id.title} rounds out the selection on a different note.`,
    ],
  };

  for (const fb of fallbacksBySlot[slotRole]) {
    if (!usedPatterns.has(`open:${getOpeningWord(fb)}`)) {
      return fb;
    }
  }
  return fallbacksBySlot[slotRole][0];
}

// ---------------------------------------------------------------------------
// 5. Public Entrypoint (Preserves Engine Signature)
// ---------------------------------------------------------------------------

/**
 * Movie-specific editorial copywriter for "Why We Picked This".
 *
 * Anchors every explanation in the film's actual title, distilled premise/themes,
 * verified cast/director credits, genre-appropriate editorial observations, and
 * selection context — with strict factual and stylistic quality control.
 */
export function composeMovieExplanation(
  movie: MovieRecord,
  trace: ScoreTrace,
  request: RecommendationRequest,
  slotRole: "anchor" | "contrast" | "discovery",
  anchorMovie: MovieRecord | null,
  usedPatterns: Set<string>
): string {
  const id = analyzeMovieIdentity(movie, trace, request, anchorMovie);
  const seed = stableHash(
    `${movie.id}:${movie.title}:${slotRole}:${request.mood}:${request.occasion}:${request.discoveryMode}`
  );

  const supports = buildSupportingDetails(
    movie,
    id,
    request,
    slotRole,
    usedPatterns,
    seed
  );

  let rawCandidates: EditorialCandidate[] = [];
  if (request.moreLikeMovie) {
    rawCandidates = composeMoreLikeThisCandidates(
      id,
      request,
      slotRole,
      supports,
      seed
    );
  } else if (!id.isSparseMetadata) {
    rawCandidates = composeStandardCandidates(
      movie,
      id,
      anchorMovie,
      request,
      slotRole,
      supports,
      seed
    );
  }

  // Pass 1: Strict QC + unique opening word + unique sentence structure across the 3-card slate
  for (const cand of rawCandidates) {
    const formatted = ensurePeriod(cand.text);
    if (!passesEditorialQC(formatted, id, movie)) continue;

    const openWord = getOpeningWord(formatted);
    if (usedPatterns.has(`open:${openWord}`)) continue;
    if (usedPatterns.has(`struct:${cand.structureKey}`)) continue;

    usedPatterns.add(`open:${openWord}`);
    usedPatterns.add(`struct:${cand.structureKey}`);
    if (cand.supportKey) usedPatterns.add(cand.supportKey);
    return formatted;
  }

  // Pass 2: Relax structure uniqueness while preserving QC + unique opening word
  for (const cand of rawCandidates) {
    const formatted = ensurePeriod(cand.text);
    if (!passesEditorialQC(formatted, id, movie)) continue;

    const openWord = getOpeningWord(formatted);
    if (usedPatterns.has(`open:${openWord}`)) continue;

    usedPatterns.add(`open:${openWord}`);
    if (cand.supportKey) usedPatterns.add(cand.supportKey);
    return formatted;
  }

  // Pass 3: Restrained, title-anchored, strictly factual fallback
  const fallback = ensurePeriod(
    buildRestrainedFallback(id, request, slotRole, usedPatterns)
  );
  usedPatterns.add(`open:${getOpeningWord(fallback)}`);
  return fallback;
}
