export interface LoaderFact {
  id: string;
  type: "fact" | "tip" | "news";
  text: string;
}

export const EVERGREEN_LOADER_FACTS: LoaderFact[] = [
  // Quick Vibe Tips
  { id: "tip-1", type: "tip", text: "Tip: Tap 'Off vibe' on any pick to steer the next one instantly." },
  { id: "tip-2", type: "tip", text: "Fun fact: People spend an average of 18 minutes scrolling before picking a movie — we're beating that in 5s." },
  { id: "tip-3", type: "tip", text: "Tip: Mix two moods together (like 'cozy' + 'mystery') for sharper hidden gems." },
  { id: "tip-4", type: "tip", text: "Tip: Mention a movie you loved recently to anchor the exact pacing you want." },
  { id: "tip-5", type: "tip", text: "Tip: Add a runtime limit like 'under 100 min' when you want a tight watch." },

  // Iconic Casting & First-Time Roles
  { id: "fact-1", type: "fact", text: "Fun fact: Alan Rickman was 41 and had never acted in a feature film before playing Hans Gruber in Die Hard." },
  { id: "fact-2", type: "fact", text: "Fun fact: Will Smith turned down Neo in The Matrix to star in Wild Wild West." },
  { id: "fact-3", type: "fact", text: "Fun fact: Heath Ledger locked himself in a hotel room for a month to build the Joker's voice and diary for The Dark Knight." },
  { id: "fact-4", type: "fact", text: "Fun fact: Robert Downey Jr. was paid $500,000 for the first Iron Man — and over $75 million for Endgame." },
  { id: "fact-5", type: "fact", text: "Fun fact: Sean Connery turned down Gandalf in Lord of the Rings because he didn't understand the script, passing on $450M." },
  { id: "fact-6", type: "fact", text: "Fun fact: Hugh Jackman was a last-minute replacement for Wolverine after Dougray Scott got stuck filming Mission: Impossible 2." },
  { id: "fact-7", type: "fact", text: "Fun fact: Tom Holland found out he was cast as Spider-Man by scrolling through Marvel's Instagram." },
  { id: "fact-8", type: "fact", text: "Fun fact: Matt Damon turned down Avatar and 10% of its profits — a decision worth roughly $250 million." },
  { id: "fact-9", type: "fact", text: "Fun fact: Johnny Depp was originally considered for Ferris Bueller, while Jim Carrey was considered for Captain Jack Sparrow." },
  { id: "fact-10", type: "fact", text: "Fun fact: Interstellar wasn't Timothée Chalamet's first film, but he cried after seeing his role was mostly cut." },

  // Oscars & Award Surprises
  { id: "fact-11", type: "fact", text: "Fun fact: Anthony Hopkins won Best Actor for The Silence of the Lambs with only 16 minutes of screen time." },
  { id: "fact-12", type: "fact", text: "Fun fact: Parasite (2019) became the first non-English language film in history to win Best Picture." },
  { id: "fact-13", type: "fact", text: "Fun fact: Beatrice Straight won an Oscar for Network (1976) after appearing on screen for just 5 minutes and 2 seconds." },
  { id: "fact-14", type: "fact", text: "Fun fact: The Lord of the Rings: The Return of the King won all 11 Oscars it was nominated for — a 100% sweep." },
  { id: "fact-15", type: "fact", text: "Fun fact: Heath Ledger and Peter Finch are the only actors to ever win an Oscar posthumously." },
  { id: "fact-16", type: "fact", text: "Fun fact: Stanley Kubrick, Alfred Hitchcock, and Akira Kurosawa never won a competitive Best Director Oscar." },
  { id: "fact-17", type: "fact", text: "Fun fact: Walt Disney holds the all-time Oscar record with 26 wins from 59 nominations." },
  { id: "fact-18", type: "fact", text: "Fun fact: Leonardo DiCaprio waited 22 years and 5 nominations before finally winning his first Oscar for The Revenant." },
  { id: "fact-19", type: "fact", text: "Fun fact: RRR's 'Naatu Naatu' became the first song from an Indian film to win the Oscar for Best Original Song." },
  { id: "fact-20", type: "fact", text: "Fun fact: Everything Everywhere All at Once swept 7 Oscars on a $25M budget, including 3 of the 4 acting categories." },

  // Unscripted & Behind-the-Scenes Moments
  { id: "fact-21", type: "fact", text: "Fun fact: Viggo Mortensen actually broke two toes kicking that helmet in The Two Towers — his scream of pain was real." },
  { id: "fact-22", type: "fact", text: "Fun fact: Harrison Ford had food poisoning in Raiders of the Lost Ark, so he asked to just shoot the swordsman instead of fighting him." },
  { id: "fact-23", type: "fact", text: "Fun fact: In Django Unchained, Leonardo DiCaprio really sliced his hand on a glass and stayed in character while bleeding." },
  { id: "fact-24", type: "fact", text: "Fun fact: Robert De Niro completely improvised the iconic 'You talkin' to me?' scene in Taxi Driver." },
  { id: "fact-25", type: "fact", text: "Fun fact: The cat in Marlon Brando's lap in The Godfather was a stray Francis Ford Coppola found on the studio lot." },
  { id: "fact-26", type: "fact", text: "Fun fact: Christopher Nolan grew 500 acres of real corn for Interstellar — and sold it for a profit after filming wrapped." },
  { id: "fact-27", type: "fact", text: "Fun fact: The chestburster scene in Alien shocked the cast for real; they weren't told about the blood." },
  { id: "fact-28", type: "fact", text: "Fun fact: Jack Nicholson's 'Here's Johnny!' in The Shining was completely improvised." },
  { id: "fact-29", type: "fact", text: "Fun fact: Keanu Reeves learned over 200 martial arts moves for The Matrix while recovering from neck surgery." },
  { id: "fact-30", type: "fact", text: "Fun fact: Matt Damon and Ben Affleck wrote Good Will Hunting partly because they were tired of losing auditions." },

  // Wild Production & Budget Facts
  { id: "fact-31", type: "fact", text: "Fun fact: Paranormal Activity was shot in a week for $15,000 and grossed $193 million worldwide." },
  { id: "fact-32", type: "fact", text: "Fun fact: Pixar accidentally deleted 90% of Toy Story 2 — it was saved only because a tech director had a home backup." },
  { id: "fact-33", type: "fact", text: "Fun fact: The Jurassic Park T-Rex roar is a mix of a baby elephant, a tiger, and an alligator." },
  { id: "fact-34", type: "fact", text: "Fun fact: Titanic cost $200 million to make — more than the actual ship cost to build, adjusted for inflation." },
  { id: "fact-35", type: "fact", text: "Fun fact: Inception's rotating hallway fight was filmed in a real, giant spinning rig with no CGI." },
  { id: "fact-36", type: "fact", text: "Fun fact: The Blair Witch Project cost around $60,000, earned $250 million, and invented viral movie marketing." },
  { id: "fact-37", type: "fact", text: "Fun fact: Psycho (1960) was the first American film to show a toilet flushing on screen — and censors nearly cut it." },
  { id: "fact-38", type: "fact", text: "Fun fact: The snow in The Wizard of Oz poppy field scene was 100% pure industrial asbestos." },
  { id: "fact-39", type: "fact", text: "Fun fact: Toy Story (1995) took 800,000 machine hours to render — some single frames took 30 hours." },
  { id: "fact-40", type: "fact", text: "Fun fact: 2001: A Space Odyssey predicted iPads, video calls, and AI assistants back in 1968." },

  // Cinema Records & Viewing Habits
  { id: "fact-41", type: "fact", text: "Fun fact: People spend an average of 18 minutes scrolling streaming apps before picking a movie." },
  { id: "fact-42", type: "fact", text: "Fun fact: The Shawshank Redemption bombed at the box office in 1994, then became #1 on IMDb via VHS rentals and TV reruns." },
  { id: "fact-43", type: "fact", text: "Fun fact: The Godfather is the only franchise where two installments (Part I and Part II) both won Best Picture." },
  { id: "fact-44", type: "fact", text: "Fun fact: Spirited Away held Japan's all-time box office record for 19 years before Demon Slayer passed it." },
  { id: "fact-45", type: "fact", text: "Fun fact: Avatar (2009) held the #1 global box office spot for a decade, lost it to Endgame, then took it back in 2021." },
  { id: "fact-46", type: "fact", text: "Fun fact: Everything Everywhere All at Once's entire VFX team was just 5 people working remotely during lockdown." },
  { id: "fact-47", type: "fact", text: "Fun fact: The longest film ever made, Logistics (2012), runs for 857 hours — over 35 straight days." },
  { id: "fact-48", type: "fact", text: "Fun fact: Mad Max: Fury Road won 6 Oscars — more than any other film at the 2016 ceremony." },
  { id: "fact-49", type: "fact", text: "Fun fact: The average modern trailer is 2.5 minutes long — and often spoils the entire second act." },
  { id: "fact-50", type: "fact", text: "Fun fact: The first-ever movie ticket in 1895 cost 1 franc to watch a 50-second clip of a train arriving." },
];

let cachedNewsPromise: Promise<LoaderFact[]> | null = null;

/**
 * Fetches `/news-facts.json` once per browser session (cached in memory).
 * Returns [] cleanly on any network/parse error so evergreen facts always work.
 */
export function fetchNewsFactsOnce(): Promise<LoaderFact[]> {
  if (typeof window === "undefined") {
    return Promise.resolve([]);
  }
  if (cachedNewsPromise) {
    return cachedNewsPromise;
  }

  cachedNewsPromise = fetch("/news-facts.json", { cache: "no-cache" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { items?: unknown } | null) => {
      if (!data || !Array.isArray(data.items)) return [];
      return data.items.filter(
        (item): item is LoaderFact =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as LoaderFact).id === "string" &&
          typeof (item as LoaderFact).text === "string" &&
          (item as LoaderFact).text.trim().length > 0
      );
    })
    .catch(() => []);

  return cachedNewsPromise;
}

export function resetNewsFactsCacheForTest(): void {
  cachedNewsPromise = null;
}

/**
 * Picks a non-repeating loader fact with 70% evergreen / 30% live news weighting.
 * Guarantees two consecutive picks never share the same `id`, even across pool wraps.
 */
export function pickLoaderFact(options: {
  liveNews: LoaderFact[];
  shownIds: Set<string>;
  lastShownId?: string | null;
  rng?: () => number;
}): LoaderFact {
  const { liveNews, shownIds, lastShownId = null, rng = Math.random } = options;

  const unseenEvergreen = EVERGREEN_LOADER_FACTS.filter(
    (f) => !shownIds.has(f.id)
  );
  const unseenNews = liveNews.filter((f) => !shownIds.has(f.id));

  const chooseNews = liveNews.length > 0 && rng() < 0.3;

  let pool: LoaderFact[] = chooseNews
    ? unseenNews.length > 0
      ? unseenNews
      : unseenEvergreen
    : unseenEvergreen.length > 0
      ? unseenEvergreen
      : unseenNews;

  // If every item across all pools was already shown this session, reset pool cleanly
  // while still blocking an immediate back-to-back repeat of `lastShownId`.
  if (pool.length === 0) {
    shownIds.clear();
    if (lastShownId) shownIds.add(lastShownId);
    const combined = [...EVERGREEN_LOADER_FACTS, ...liveNews].filter(
      (f) => f.id !== lastShownId
    );
    pool = combined.length > 0 ? combined : EVERGREEN_LOADER_FACTS;
  }

  const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[Math.max(0, index)];
}
