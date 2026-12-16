/**
 * Shared Zero-Token Input Gate (Defense-in-Depth).
 *
 * Runs identically on both:
 * 1. Frontend form validation (blocks network requests + disables submit).
 * 2. Top of `POST /api/ai-vibe` (returns HTTP 400 before any LLM or TMDB call).
 */

export const MIN_VIBE_CHARS = 3;
export const MAX_VIBE_CHARS = 250;

export const INPUT_GATE_MESSAGES = {
  EMPTY_OR_SHORT:
    "Drop a mood, decade, or plot—like 'gritty 90s crime thriller'.",
  TOO_LONG:
    "Keep your vibe under 250 characters so we can lock in a sharp match.",
  NUMBERS_OR_SYMBOLS:
    "Looks like random keys. Enter a vibe, genre, or decade so we can hunt down a great film.",
  GIBBERISH:
    "Looks like random keys. Enter a vibe, genre, or decade so we can hunt down a great film.",
} as const;

export type InputGateErrorCode = keyof typeof INPUT_GATE_MESSAGES;

export type InputGateResult =
  | {
      ok: true;
      normalized: string;
    }
  | {
      ok: false;
      code: InputGateErrorCode;
      message: string;
    };

const KEYBOARD_ROWS = [
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "poiuytrewq",
  "lkjhgfdsa",
  "mnbvcxz",
  "qazwsxedcrfvtgbyhnujmikolp",
];

const EXACT_SMASH_TOKENS = new Set([
  "asdf",
  "qwer",
  "zxcv",
  "hjkl",
  "jklm",
  "qazw",
  "wsxe",
  "fghj",
  "ghjk",
  "dfgh",
  "sdfg",
  "xcvb",
  "cvbn",
  "vbnm",
  "uiop",
  "yuio",
  "tyui",
]);

function hasKeyboardRun(lower: string): boolean {
  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  for (const token of tokens) {
    if (EXACT_SMASH_TOKENS.has(token)) {
      return true;
    }
    if (token.length >= 5) {
      for (const row of KEYBOARD_ROWS) {
        for (let i = 0; i <= token.length - 5; i++) {
          const slice = token.slice(i, i + 5);
          if (row.includes(slice)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function hasRepeatedCharacterRun(lower: string): boolean {
  // 4+ identical characters in a row (e.g. "aaaa", "zzzzzz", "11111")
  return /(.)\1{3,}/.test(lower);
}

function hasAbnormalEntropyOrVowels(lower: string): boolean {
  const lettersOnly = lower.replace(/[^a-z]/g, "");
  if (lettersOnly.length < 2) {
    return true;
  }

  // Single-character or 2-character alternating spam like "ababab" or "lololo"
  if (lettersOnly.length >= 6) {
    const uniqueLetters = new Set(lettersOnly.split("")).size;
    if (uniqueLetters <= 2) {
      return true;
    }

    const vowelMatches = lettersOnly.match(/[aeiouy]/g);
    const vowelCount = vowelMatches ? vowelMatches.length : 0;
    const vowelRatio = vowelCount / lettersOnly.length;

    if (vowelCount === 0 || vowelRatio < 0.12 || vowelRatio > 0.85) {
      return true;
    }
  }

  // Check individual long tokens for impossible consonant walls (6+ consonants without y)
  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  for (const token of tokens) {
    if (token.length >= 6 && /[bcdfghjklmnpqrstvwxz]{6,}/.test(token)) {
      return true;
    }
    if (token.length >= 5 && !/[aeiouy]/.test(token)) {
      return true;
    }
  }

  return false;
}

export function validateVibeInput(raw: unknown): InputGateResult {
  if (typeof raw !== "string") {
    return {
      ok: false,
      code: "EMPTY_OR_SHORT",
      message: INPUT_GATE_MESSAGES.EMPTY_OR_SHORT,
    };
  }

  const normalized = raw.replace(/\s+/g, " ").trim();

  if (normalized.length < MIN_VIBE_CHARS) {
    return {
      ok: false,
      code: "EMPTY_OR_SHORT",
      message: INPUT_GATE_MESSAGES.EMPTY_OR_SHORT,
    };
  }

  if (normalized.length > MAX_VIBE_CHARS) {
    return {
      ok: false,
      code: "TOO_LONG",
      message: INPUT_GATE_MESSAGES.TOO_LONG,
    };
  }

  // Reject inputs with only numbers, punctuation, whitespace, or symbols
  const letters = normalized.match(/[a-zA-Z]/g);
  if (!letters || letters.length < 2) {
    return {
      ok: false,
      code: "NUMBERS_OR_SYMBOLS",
      message: INPUT_GATE_MESSAGES.NUMBERS_OR_SYMBOLS,
    };
  }

  const lower = normalized.toLowerCase();

  if (
    hasRepeatedCharacterRun(lower) ||
    hasKeyboardRun(lower) ||
    hasAbnormalEntropyOrVowels(lower)
  ) {
    return {
      ok: false,
      code: "GIBBERISH",
      message: INPUT_GATE_MESSAGES.GIBBERISH,
    };
  }

  return {
    ok: true,
    normalized,
  };
}
