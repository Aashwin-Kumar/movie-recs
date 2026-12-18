export type DayPeriod = "morning" | "afternoon" | "tonight";

export interface TimeOfDayCopy {
  period: DayPeriod;
  heading: string;
  ctaLabel: string;
  lockedLabel: string;
  shortPeriod: string;
}

export interface RoundedFinishTime {
  formatted: string;
  label: string;
  crossesMidnight: boolean;
}

export function getTimeOfDayCopy(now: Date = new Date()): TimeOfDayCopy {
  const hour = Number.isNaN(now.getTime()) ? 20 : now.getHours();

  if (hour >= 5 && hour < 12) {
    return {
      period: "morning",
      heading: "TODAY'S PICK",
      ctaLabel: "Watch Now",
      lockedLabel: "Selected for today",
      shortPeriod: "today",
    };
  }

  if (hour >= 12 && hour < 17) {
    return {
      period: "afternoon",
      heading: "AFTERNOON PICK",
      ctaLabel: "Watch Now",
      lockedLabel: "Selected for this afternoon",
      shortPeriod: "this afternoon",
    };
  }

  return {
    period: "tonight",
    heading: "TONIGHT'S PICK",
    ctaLabel: "Watch This Tonight",
    lockedLabel: "Selected for tonight",
    shortPeriod: "tonight",
  };
}

/**
 * Estimates when a movie finishes if started now + a ~5-minute setup buffer,
 * rounded to the nearest 5 minutes with clean midnight rollover formatting.
 */
export function formatRoundedFinishTime(
  runtimeMinutes: number | null | undefined,
  now: Date = new Date(),
  bufferMinutes = 5
): RoundedFinishTime | null {
  if (
    typeof runtimeMinutes !== "number" ||
    !Number.isFinite(runtimeMinutes) ||
    runtimeMinutes <= 0 ||
    Number.isNaN(now.getTime())
  ) {
    return null;
  }

  const startMinutesOfDay = now.getHours() * 60 + now.getMinutes();
  const totalAdded = Math.round(runtimeMinutes + bufferMinutes);
  const rawFinishMinutes = startMinutesOfDay + totalAdded;
  const roundedTotal = Math.round(rawFinishMinutes / 5) * 5;
  const crossesMidnight = roundedTotal >= 1440;
  const modMinutes = ((roundedTotal % 1440) + 1440) % 1440;

  const hours24 = Math.floor(modMinutes / 60);
  const mins = modMinutes % 60;
  const ampm = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const formatted = `~${hours12}:${String(mins).padStart(2, "0")} ${ampm}`;

  return {
    formatted,
    label: `Credits roll ${formatted}`,
    crossesMidnight,
  };
}
