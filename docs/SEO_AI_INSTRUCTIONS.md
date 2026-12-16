# Film Recommender — SEO-Safe AI Content Generation Rules

All LLM prompts and editorial copy generators in **Film Recommender** (`src/lib/aiPipeline.ts`, `src/lib/explanations.ts`) must follow these 4 non-negotiable quality standards to prevent Scaled Content Abuse demotions and maximize user engagement (NavBoost) and AI search citation readiness (GEO):

## 1. High Information Gain (Zero Boilerplate)
- Every movie pitch (`why`) and summary must reference concrete, film-specific traits: tone, pacing, narrative hook, directorial style, or era feel.
- **Banned:** Repetitive Mad-Libs templates (e.g., `"delivers razor-sharp X tension built for your Y vibe"` or `"Hand-picked ... picks"`).
- **Fallback rule:** If a deterministic TMDB discovery backfill slot is ever required after a valid LLM parse, trim the film's real TMDB `overview` cleanly at a sentence boundary (`trimOverviewToPitch`) rather than generating synthetic template copy.

## 2. Natural Semantic Vocabulary (No Keyword Stuffing)
- Use natural film-lover language (*mood, subgenre, cinematography, pacing, plot hook, decade, ensemble chemistry*).
- Never mechanically repeat `"film recommender"` or echo the user's raw prompt string inside `vibe_summary` or `why`.

## 3. Strict Length & Formatting Discipline
- Keep card pitches (`why`) between **25 and 35 words** (2 punchy sentences) for clean mobile readability without clipping and concise snippet extraction.
- Keep `vibe_summary` in natural sentence case (`<= 14 words`).
- Never output ALL-CAPS echoed prompts, markdown code fences, or plot spoilers.

## 4. Canonical Entity Accuracy
- Always pair exact official theatrical movie titles with verified 4-digit release years (`primary_release_year`) before resolving against TMDB.
- Post-verify every candidate against `[year_min, year_max]`, genre overlap, and `isSameFranchise` so entity metadata aligns cleanly with JSON-LD `Movie` / `ItemList` schema and search indexing.
