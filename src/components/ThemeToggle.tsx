"use client";

import { useEffect, useState } from "react";

const THEME_STORAGE_KEY = "movie_recs_theme_v1";
const THEME_EVENT = "filmrecommender-theme-change";

type ThemeMode = "light" | "dark";

type ViewTransitionLike = {
  ready: Promise<void>;
};

type DocumentWithTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

function applyThemeToDom(theme: ThemeMode) {
  const root = document.documentElement;
  if (theme === "dark") {
    root.dataset.theme = "dark";
  } else {
    delete root.dataset.theme;
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "dark" ? "#0D0E14" : "#FAFBF7");
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const syncFromDom = () => {
      const current: ThemeMode =
        document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      setTheme(current);
    };

    syncFromDom();
    setMounted(true);

    const onThemeEvent = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail;
      if (detail === "dark" || detail === "light") {
        setTheme(detail);
      } else {
        syncFromDom();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const next: ThemeMode = e.newValue === "dark" ? "dark" : "light";
        applyThemeToDom(next);
        setTheme(next);
      }
    };

    window.addEventListener(THEME_EVENT, onThemeEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onThemeEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";

    const commitTheme = () => {
      applyThemeToDom(next);
      setTheme(next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage quota / private mode errors
      }
      window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: next }));
    };

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const doc = document as DocumentWithTransition;

    if (!doc.startViewTransition || prefersReducedMotion) {
      commitTheme();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      commitTheme();
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 540,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        // Ignore if transition was interrupted
      });
  };

  const isDark = mounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to night mode"}
      title={isDark ? "Switch to Light Mode" : "Switch to Night Mode"}
      className="theme-toggle-btn nb-btn relative inline-flex shrink-0 items-center rounded-full p-1 transition-colors"
      style={{
        width: "56px",
        height: "32px",
        backgroundColor: isDark ? "#1B1E2E" : "#FFF8D6",
      }}
    >
      {/* Twinkling stars in night mode */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2 top-1.5 flex items-center gap-0.5 transition-all duration-300"
        style={{
          opacity: isDark ? 1 : 0,
          transform: isDark ? "scale(1) rotate(0deg)" : "scale(0.3) rotate(-45deg)",
        }}
      >
        <span className="theme-star-1 block h-1.5 w-1.5 rounded-full bg-[#D0FF00]" />
        <span className="theme-star-2 mt-1.5 block h-1 w-1 rounded-full bg-[#00BCC8]" />
      </span>

      {/* Subtle sun dots in light mode */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-2 flex items-center gap-0.5 transition-all duration-300"
        style={{
          opacity: isDark ? 0 : 0.7,
          transform: isDark ? "scale(0.3)" : "scale(1)",
        }}
      >
        <span className="block h-1.5 w-1.5 rounded-full bg-[#FF5C8D]" />
      </span>

      {/* Sliding Sun / Moon knob */}
      <span
        aria-hidden="true"
        className="flex items-center justify-center rounded-full border-2 border-[#111111]"
        style={{
          width: "22px",
          height: "22px",
          backgroundColor: isDark ? "#00BCC8" : "#FFD400",
          transform: isDark
            ? "translateX(22px) rotate(360deg)"
            : "translateX(0px) rotate(0deg)",
          transition:
            "transform 460ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 300ms ease",
        }}
      >
        {isDark ? (
          /* Crisp crescent moon */
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 text-[#111111]"
            fill="currentColor"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
          </svg>
        ) : (
          /* Crisp sun */
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 text-[#111111]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="4" fill="currentColor" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        )}
      </span>
    </button>
  );
}
