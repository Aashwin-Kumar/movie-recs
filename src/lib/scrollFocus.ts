export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type ScrollTargetOptions =
  | ScrollLogicalPosition
  | {
      align?: "top" | "center" | "nearest";
      offsetPx?: number;
    };

export function afterLayoutPaint(fn: () => void): () => void {
  if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") {
    fn();
    return () => {};
  }
  let raf2 = 0;
  const raf1 = requestAnimationFrame(() => {
    raf2 = requestAnimationFrame(fn);
  });
  return () => {
    cancelAnimationFrame(raf1);
    if (raf2) cancelAnimationFrame(raf2);
  };
}

export function scrollToElement(
  el: HTMLElement | null | undefined,
  target: ScrollTargetOptions = "start"
): void {
  if (!el || typeof window === "undefined") return;

  const opts =
    typeof target === "string"
      ? {
          align: (target === "center"
            ? "center"
            : target === "nearest"
              ? "nearest"
              : "top") as "top" | "center" | "nearest",
          offsetPx: 24,
        }
      : {
          align: target.align ?? "top",
          offsetPx: target.offsetPx ?? 24,
        };

  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const elTop = window.scrollY + rect.top;
  const offset = opts.offsetPx;

  let nextTop: number | null = null;

  if (opts.align === "nearest") {
    if (rect.top >= offset && rect.bottom <= vh - offset) {
      return;
    }
    nextTop =
      rect.height <= vh - 48
        ? Math.max(0, elTop - (vh - rect.height) / 2)
        : Math.max(0, elTop - offset);
  } else if (opts.align === "center") {
    nextTop =
      rect.height <= vh - 48
        ? Math.max(0, elTop - (vh - rect.height) / 2)
        : Math.max(0, elTop - offset);
  } else {
    nextTop = elTop <= 96 ? 0 : Math.max(0, elTop - offset);
  }

  window.scrollTo({ top: nextTop, behavior });
}

export function focusWithoutScroll(el: HTMLElement | null | undefined): void {
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}
