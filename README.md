# FilmRecommender

**"Stop scrolling. Find your next movie."**

A fast, lightweight, free-tier movie recommendation web app built with Next.js, TypeScript, and Tailwind CSS. Go from opening the app to three tailored movie recommendations in three quick taps.

## Features

- **3-step discovery flow (< 10 seconds)**: Pick your mood, viewing occasion, and discovery style (Popular Picks, Balanced Recommendations, or Hidden Gems), plus optional Genre, Language, Runtime, and Release Period filters.
- **Deterministic recommendation engine**: Configurable weighted scoring (Mood 30%, Genre 25%, Personal Interests 15%, Occasion 10%, Release 10%, Discovery Balance 10%) with gradual filter relaxation and honest match explanations.
- **Instant feedback loop**: Already Watched, Not Interested, More Like This, Save to Watchlist, Find Another Movie, and Surprise Me — stored locally in `localStorage` with zero accounts or paid databases.
- **API-light & resilient**: Server-side TMDB caching, in-flight request deduplication, lazy-loaded `w500` posters, and an automatic curated offline fallback catalog when TMDB is not configured or temporarily unavailable.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Optional: Connect Free TMDB API

Copy `.env.example` to `.env.local` and add your free TMDB v3 API key or v4 Read Access Token:

```env
TMDB_API_KEY=your_key_here
# or
TMDB_READ_ACCESS_TOKEN=your_token_here
```

If left blank, the app runs out of the box using the built-in curated catalog with zero external API calls.

## Scripts

- `npm run dev` — Start local dev server
- `npm test` — Run deterministic recommendation engine unit tests
- `npm run build` — Production build for Cloudflare Workers
- `npm run deploy` — Build and deploy to Cloudflare Workers

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.
