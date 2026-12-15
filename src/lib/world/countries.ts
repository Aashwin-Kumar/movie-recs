import type { CountryProfile, WorldCountryCode } from "./types.ts";

const TMDB_W780 = "https://image.tmdb.org/t/p/w780";
const TMDB_W1280 = "https://image.tmdb.org/t/p/w1280";

/**
 * Curated list of major film-producing countries with verified country-of-origin codes,
 * native cinema languages, editorial SEO metadata, and iconic TMDB film stills.
 */
export const WORLD_COUNTRIES: CountryProfile[] = [
  {
    code: "JP",
    slug: "japan",
    name: "Japan",
    demonym: "Japanese",
    flag: "🇯🇵",
    primaryLanguages: ["ja"],
    enforceOriginalLanguage: true,
    seoTitle: "Japanese Movies Worth Watching | Cinema Around the World",
    seoDescription:
      "Explore the best of Japanese cinema, from Kurosawa classics and acclaimed modern dramas to visionary anime and psychological thrillers.",
    editorialEyebrow: "East Asian Cinema",
    editorialIntro:
      "From postwar humanist landmarks and masterwork animation to razor-sharp contemporary dramas and thrillers, Japanese cinema pairs precision craft with deep emotional resonance.",
    cardTagline: "Masterwork animation, timeless classics & psychological depth.",
    accentColor: "#D0FF00",
    cardBackdropUrl: `${TMDB_W780}/m4TUa2ciEWSlk37rOsjiSIvZDXE.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/m4TUa2ciEWSlk37rOsjiSIvZDXE.jpg`,
    heroFocalDesktop: "50% 35%",
    heroFocalMobile: "55% 30%",
    heroFilmTitle: "Spirited Away (2001)",
    minVoteScale: 0.9,
  },
  {
    code: "KR",
    slug: "south-korea",
    name: "South Korea",
    demonym: "Korean",
    flag: "🇰🇷",
    primaryLanguages: ["ko"],
    enforceOriginalLanguage: true,
    seoTitle: "Discover the Best of Korean Cinema | FilmRecommender",
    seoDescription:
      "Discover standout South Korean films across tense thrillers, sharp social satires, acclaimed dramas, and under-the-radar hidden gems.",
    editorialEyebrow: "Korean New Wave & Beyond",
    editorialIntro:
      "South Korean cinema is celebrated worldwide for fearless genre-blending, gripping revenge thrillers, incisive dark comedies, and deeply felt human drama.",
    cardTagline: "Razor-sharp thrillers, dark satires & fearless genre cinema.",
    accentColor: "#00BCC8",
    cardBackdropUrl: `${TMDB_W780}/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg`,
    heroFocalDesktop: "50% 25%",
    heroFocalMobile: "50% 22%",
    heroFilmTitle: "Parasite (2019)",
    minVoteScale: 0.9,
  },
  {
    code: "IN",
    slug: "india",
    name: "India",
    demonym: "Indian",
    flag: "🇮🇳",
    primaryLanguages: ["hi", "ta", "te", "ml", "kn", "bn", "mr", "pa"],
    enforceOriginalLanguage: false,
    seoTitle: "Hidden Gems & Essential Films from Indian Cinema | FilmRecommender",
    seoDescription:
      "Explore Indian cinema across Hindi, Malayalam, Tamil, Telugu, and Bengali films, from acclaimed dramas and thrillers to modern epics.",
    editorialEyebrow: "Multi-Regional Cinema",
    editorialIntro:
      "Spanning Hindi, Malayalam, Tamil, Telugu, and Bengali traditions, Indian cinema offers everything from taut small-town thrillers and intimate dramas to grand big-screen spectacles.",
    cardTagline: "Grand epics, gripping regional thrillers & heartfelt dramas.",
    accentColor: "#FFD400",
    cardBackdropUrl: `${TMDB_W780}/i0Y0wP8H6SRgjr6QmuwbtQbS24D.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/i0Y0wP8H6SRgjr6QmuwbtQbS24D.jpg`,
    heroFocalDesktop: "50% 20%",
    heroFocalMobile: "52% 18%",
    heroFilmTitle: "RRR (2022)",
    minVoteScale: 0.75,
  },
  {
    code: "FR",
    slug: "france",
    name: "France",
    demonym: "French",
    flag: "🇫🇷",
    primaryLanguages: ["fr"],
    enforceOriginalLanguage: true,
    seoTitle: "French Cinema to Explore | FilmRecommender",
    seoDescription:
      "Discover essential French movies, from New Wave classics and Cannes winners to sharp modern thrillers, romances, and comedies.",
    editorialEyebrow: "European Cinema",
    editorialIntro:
      "Home of the French New Wave and modern festival standouts, French cinema balances intellectual curiosity, intimate character studies, and sleek genre storytelling.",
    cardTagline: "New Wave charm, Cannes winners & sleek modern thrillers.",
    accentColor: "#FF5C8D",
    cardBackdropUrl: `${TMDB_W780}/6n53UI4mX9QMfe2S0Pgt8mGebY1.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/6n53UI4mX9QMfe2S0Pgt8mGebY1.jpg`,
    heroFocalDesktop: "50% 24%",
    heroFocalMobile: "55% 22%",
    heroFilmTitle: "Amélie (2001)",
    minVoteScale: 0.9,
  },
  {
    code: "GB",
    slug: "united-kingdom",
    name: "United Kingdom",
    demonym: "British",
    flag: "🇬🇧",
    primaryLanguages: ["en"],
    enforceOriginalLanguage: true,
    seoTitle: "British Movies Worth Watching | FilmRecommender",
    seoDescription:
      "Browse standout British cinema, including razor-sharp comedies, gritty crime thrillers, period dramas, and acclaimed independent films.",
    editorialEyebrow: "British Film",
    editorialIntro:
      "British cinema thrives on dry wit, social realism, atmospheric thrillers, and unforgettable performances across both studio landmarks and fearless indies.",
    cardTagline: "Dry wit, gritty crime stories & atmospheric prestige cinema.",
    accentColor: "#00BCC8",
    cardBackdropUrl: `${TMDB_W780}/wkA622CCN2X0uwpgqYEOnUYEDf5.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/wkA622CCN2X0uwpgqYEOnUYEDf5.jpg`,
    heroFocalDesktop: "50% 22%",
    heroFocalMobile: "50% 20%",
    heroFilmTitle: "Skyfall (2012)",
    minVoteScale: 1.0,
  },
  {
    code: "US",
    slug: "united-states",
    name: "United States",
    demonym: "American",
    flag: "🇺🇸",
    primaryLanguages: ["en"],
    enforceOriginalLanguage: true,
    seoTitle: "American Cinema & Indie Hidden Gems | FilmRecommender",
    seoDescription:
      "Explore standout American films beyond the obvious blockbusters, from acclaimed indies and modern classics to genre-defining thrillers.",
    editorialEyebrow: "American & Indie Cinema",
    editorialIntro:
      "Beyond mainstream franchises, American cinema encompasses fearless independent voices, neo-noir classics, inventive sci-fi, and sharply written dramas.",
    cardTagline: "Visionary sci-fi, neo-noir classics & fearless indie voices.",
    accentColor: "#D0FF00",
    cardBackdropUrl: `${TMDB_W780}/gNdLJU9TxrpGx4dkZidjys3fyy0.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/gNdLJU9TxrpGx4dkZidjys3fyy0.jpg`,
    heroFocalDesktop: "50% 35%",
    heroFocalMobile: "52% 32%",
    heroFilmTitle: "Blade Runner 2049 (2017)",
    minVoteScale: 1.35,
  },
  {
    code: "IT",
    slug: "italy",
    name: "Italy",
    demonym: "Italian",
    flag: "🇮🇹",
    primaryLanguages: ["it"],
    enforceOriginalLanguage: true,
    seoTitle: "Italian Cinema Worth Discovering | FilmRecommender",
    seoDescription:
      "Explore Italian movies from neorealist masterpieces and stylish giallo thrillers to poignant modern dramas and beloved comedies.",
    editorialEyebrow: "Mediterranean Cinema",
    editorialIntro:
      "Italian cinema shaped modern filmmaking through neorealism, operatic visuals, and deeply expressive storytelling that continues in vibrant contemporary dramas.",
    cardTagline: "Neorealist icons, operatic visuals & deeply expressive drama.",
    accentColor: "#FFD400",
    cardBackdropUrl: `${TMDB_W780}/zoVeIgKzGJzpdG6Gwnr7iOYfIMU.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/zoVeIgKzGJzpdG6Gwnr7iOYfIMU.jpg`,
    heroFocalDesktop: "50% 25%",
    heroFocalMobile: "55% 22%",
    heroFilmTitle: "Cinema Paradiso (1988)",
    minVoteScale: 0.75,
  },
  {
    code: "ES",
    slug: "spain",
    name: "Spain",
    demonym: "Spanish",
    flag: "🇪🇸",
    primaryLanguages: ["es"],
    enforceOriginalLanguage: true,
    seoTitle: "Spanish Movies & Thrillers to Watch | FilmRecommender",
    seoDescription:
      "Discover the best of Spanish cinema, renowned for twist-filled mysteries, bold horror, vibrant dramas, and acclaimed festival hits.",
    editorialEyebrow: "Iberian Cinema",
    editorialIntro:
      "Spanish filmmakers excel at twist-laden mysteries, atmospheric horror, and emotionally bold dramas driven by unforgettable ensembles.",
    cardTagline: "Twist-laden mysteries, bold dark fantasy & intense horror.",
    accentColor: "#FF5C8D",
    cardBackdropUrl: `${TMDB_W780}/6G6nqSW9S7EHA9HrYl0Z8uo2H7f.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/6G6nqSW9S7EHA9HrYl0Z8uo2H7f.jpg`,
    heroFocalDesktop: "50% 30%",
    heroFocalMobile: "58% 28%",
    heroFilmTitle: "Pan's Labyrinth (2006)",
    minVoteScale: 0.8,
  },
  {
    code: "DE",
    slug: "germany",
    name: "Germany",
    demonym: "German",
    flag: "🇩🇪",
    primaryLanguages: ["de"],
    enforceOriginalLanguage: true,
    seoTitle: "German Cinema Worth Watching | FilmRecommender",
    seoDescription:
      "Explore German films across gripping historical dramas, kinetic thrillers, inventive sci-fi, and critically acclaimed festival standouts.",
    editorialEyebrow: "Central European Cinema",
    editorialIntro:
      "From expressionist roots to razor-sharp contemporary dramas and kinetic thrillers, German cinema brings rigor, tension, and striking visual craft.",
    cardTagline: "Gripping historical thrillers, kinetic pace & visual rigor.",
    accentColor: "#00BCC8",
    cardBackdropUrl: `${TMDB_W780}/g11nKgir3nIhlG2gIDWIvJeR4fz.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/g11nKgir3nIhlG2gIDWIvJeR4fz.jpg`,
    heroFocalDesktop: "50% 22%",
    heroFocalMobile: "50% 20%",
    heroFilmTitle: "The Lives of Others (2006)",
    minVoteScale: 0.75,
  },
  {
    code: "MX",
    slug: "mexico",
    name: "Mexico",
    demonym: "Mexican",
    flag: "🇲🇽",
    primaryLanguages: ["es"],
    enforceOriginalLanguage: true,
    seoTitle: "Mexican Cinema to Discover | FilmRecommender",
    seoDescription:
      "Explore essential Mexican films, from visionary modern auteurs and gritty crime dramas to poetic coming-of-age stories and dark genre gems.",
    editorialEyebrow: "Latin American Cinema",
    editorialIntro:
      "Mexican cinema blends raw energy, rich visual poetry, and fearless storytelling from Golden Age legends to today's most acclaimed international auteurs.",
    cardTagline: "Poetic auteur dramas, raw crime stories & bold genre gems.",
    accentColor: "#D0FF00",
    cardBackdropUrl: `${TMDB_W780}/zl9uqCl5iUSb50sTk2BPzw6bJnU.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/zl9uqCl5iUSb50sTk2BPzw6bJnU.jpg`,
    heroFocalDesktop: "50% 32%",
    heroFocalMobile: "48% 30%",
    heroFilmTitle: "Roma (2018)",
    minVoteScale: 0.65,
  },
  {
    code: "IR",
    slug: "iran",
    name: "Iran",
    demonym: "Iranian",
    flag: "🇮🇷",
    primaryLanguages: ["fa"],
    enforceOriginalLanguage: true,
    seoTitle: "Iranian Cinema Masterpieces & Hidden Gems | FilmRecommender",
    seoDescription:
      "Discover acclaimed Iranian cinema celebrated at Cannes and the Oscars for moral tension, humanist storytelling, and extraordinary performances.",
    editorialEyebrow: "World Cinema Auteurs",
    editorialIntro:
      "Iranian cinema is revered globally for turning everyday human dilemmas into riveting, morally complex masterpieces with extraordinary emotional clarity.",
    cardTagline: "Oscar-winning moral tension & deeply humanist storytelling.",
    accentColor: "#FFD400",
    cardBackdropUrl: `${TMDB_W780}/vSQ2FK4LzevXeHeXvEHb7t4I0SW.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/vSQ2FK4LzevXeHeXvEHb7t4I0SW.jpg`,
    heroFocalDesktop: "50% 24%",
    heroFocalMobile: "52% 22%",
    heroFilmTitle: "A Separation (2011)",
    minVoteScale: 0.45,
  },
  {
    code: "SE",
    slug: "sweden",
    name: "Sweden",
    demonym: "Swedish",
    flag: "🇸🇪",
    primaryLanguages: ["sv"],
    enforceOriginalLanguage: true,
    seoTitle: "Swedish Cinema & Nordic Standouts | FilmRecommender",
    seoDescription:
      "Explore Swedish movies from Bergman classics and chilling Nordic thrillers to deadpan modern satires and heartfelt dramas.",
    editorialEyebrow: "Nordic Cinema",
    editorialIntro:
      "Swedish cinema pairs stark atmospheric beauty with piercing psychological insight, spanning timeless classics, icy genre thrillers, and sharp modern satire.",
    cardTagline: "Bergman classics, icy Nordic thrillers & deadpan satire.",
    accentColor: "#FF5C8D",
    cardBackdropUrl: `${TMDB_W780}/6s2BqtDvp1BMiP70zCDU5OW6hMy.jpg`,
    heroBackdropUrl: `${TMDB_W1280}/6s2BqtDvp1BMiP70zCDU5OW6hMy.jpg`,
    heroFocalDesktop: "50% 28%",
    heroFocalMobile: "50% 25%",
    heroFilmTitle: "The Seventh Seal (1957)",
    minVoteScale: 0.55,
  },
];

export const COUNTRY_BY_CODE: Record<WorldCountryCode, CountryProfile> =
  Object.fromEntries(WORLD_COUNTRIES.map((c) => [c.code, c])) as Record<
    WorldCountryCode,
    CountryProfile
  >;

export const COUNTRY_BY_SLUG: Record<string, CountryProfile> = Object.fromEntries(
  WORLD_COUNTRIES.map((c) => [c.slug, c])
);

export function getCountryByCode(code: string | null | undefined): CountryProfile | null {
  if (!code) return null;
  const upper = code.toUpperCase() as WorldCountryCode;
  return COUNTRY_BY_CODE[upper] ?? null;
}

export function getCountryBySlug(slug: string | null | undefined): CountryProfile | null {
  if (!slug) return null;
  return COUNTRY_BY_SLUG[slug.toLowerCase()] ?? null;
}
