import React from "react";

interface StreamingBrandIconProps {
  appId: string;
  className?: string;
}

/**
 * Crisp inline brand icon tiles for popular streaming platforms.
 * Uses `.nb-brand-tile` so dark-mode global utility overrides never alter brand colors.
 */
export function StreamingBrandIcon({
  appId,
  className = "",
}: StreamingBrandIconProps) {
  const baseClass = `nb-brand-tile inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md border-[1.5px] border-[#111111] select-none ${className}`;

  switch (appId) {
    case "netflix":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#141414" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path d="M6.5 4h3v16h-3V4Z" fill="#B20710" />
            <path d="M14.5 4h3v16h-3V4Z" fill="#B20710" />
            <path d="M6.5 4h3l8 16h-3L6.5 4Z" fill="#E50914" />
          </svg>
        </span>
      );

    case "prime":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#00A8E1" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <text
              x="12"
              y="12.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="6.6"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="-0.3"
            >
              prime
            </text>
            <path
              d="M5 15.3c4.2 2.4 9.5 2.4 13.7-.2"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M16.6 13.8l2.5 1-1.3 2.3"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      );

    case "disney":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#113CCF" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M4.2 11.2c3.5-4.3 11.5-4.6 15.2-.5"
              stroke="#7CE8FF"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <text
              x="12"
              y="17.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9.5"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              D+
            </text>
          </svg>
        </span>
      );

    case "apple":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#111111" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M13.2 6.8c.5-.7.9-1.6.8-2.5-.8.1-1.8.6-2.3 1.3-.5.6-.9 1.5-.8 2.4.9.1 1.8-.4 2.3-1.2Zm1.9 4.9c0-1.6 1.3-2.5 1.4-2.5-.8-1.1-2-1.3-2.4-1.3-1-.1-2 .6-2.5.6s-1.3-.6-2.2-.6c-1.1 0-2.2.7-2.8 1.7-1.2 2-.3 5.1.8 6.8.6.8 1.2 1.7 2.1 1.7.8 0 1.2-.5 2.2-.5s1.3.5 2.2.5c.9 0 1.5-.8 2.1-1.7.7-1 .9-1.9.9-2-.1 0-1.8-.7-1.8-2.7Z"
              fill="#FFFFFF"
            />
          </svg>
        </span>
      );

    case "max":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#002BE7" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <text
              x="12"
              y="15"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.8"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="-0.4"
            >
              max
            </text>
            <circle cx="12" cy="12.2" r="1.15" fill="#70A6FF" />
          </svg>
        </span>
      );

    case "hulu":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#0B0C10" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <text
              x="12"
              y="15"
              textAnchor="middle"
              fill="#1CE783"
              fontSize="7.8"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="-0.2"
            >
              hulu
            </text>
          </svg>
        </span>
      );

    case "mubi":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#111111" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <circle cx="6.5" cy="7.5" r="1.9" fill="#FFFFFF" />
            <circle cx="12" cy="7.5" r="1.9" fill="#FFFFFF" />
            <circle cx="6.5" cy="12.2" r="1.9" fill="#FFFFFF" />
            <circle cx="12" cy="12.2" r="1.9" fill="#FFFFFF" />
            <circle cx="17.5" cy="12.2" r="1.9" fill="#FFFFFF" />
            <circle cx="6.5" cy="16.9" r="1.9" fill="#FFFFFF" />
            <circle cx="12" cy="16.9" r="1.9" fill="#FFFFFF" />
          </svg>
        </span>
      );

    case "sonyliv":
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{
            background:
              "linear-gradient(135deg, #211C42 0%, #6A1B9A 55%, #FF6D00 100%)",
          }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <text
              x="12"
              y="15.2"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.8"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="-0.3"
            >
              LIV
            </text>
          </svg>
        </span>
      );

    case "zee5":
    default:
      return (
        <span
          aria-hidden="true"
          className={baseClass}
          style={{ backgroundColor: "#141026" }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <circle
              cx="12"
              cy="12"
              r="7.8"
              stroke="#B266FF"
              strokeWidth="1.6"
              strokeDasharray="34 10"
            />
            <text
              x="12"
              y="15.2"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.5"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              Z5
            </text>
          </svg>
        </span>
      );
  }
}
