import { useId } from "react";
import { Link } from "react-router-dom";

// Vectorized FisherP fish + champagne wave emblem matching official brand mark
const DORSAL_FIN_PATH =
  "M61.50 4.00C69.01 3.95 96.00 4.00 96.00 4.00C96.00 4.00 94.72 7.46 93.12 9.43C91.53 11.40 88.49 14.22 86.42 15.82C84.34 17.42 82.85 18.16 80.67 19.01C78.48 19.87 78.16 20.61 73.32 20.93C68.47 21.25 56.81 20.66 51.60 20.93C46.38 21.20 45.26 21.52 42.01 22.53C38.77 23.54 34.88 25.46 32.11 27.00C29.34 28.54 28.54 29.02 25.40 31.79C22.26 34.56 16.83 39.25 13.26 43.61C9.70 47.98 4.00 57.99 4.00 57.99C4.00 57.99 4.48 50.53 5.28 46.81C6.08 43.08 6.93 39.67 8.79 35.62C10.66 31.58 14.01 25.94 16.46 22.53C18.91 19.12 21.25 17.15 23.49 15.18C25.72 13.21 27.05 12.20 29.87 10.71C32.70 9.22 36.90 7.30 40.42 6.24C43.93 5.17 47.44 4.69 50.96 4.32C54.47 3.95 53.99 4.05 61.50 4.00Z";

const FISH_HEAD_PATH =
  "M52.56 26.68C59.85 26.57 88.01 27.32 88.01 27.32C88.01 27.32 87.69 29.93 86.10 32.11C84.50 34.29 80.83 38.34 78.43 40.42C76.03 42.49 74.06 43.50 71.72 44.57C69.38 45.63 66.50 46.43 64.38 46.81C62.25 47.18 60.54 47.28 58.94 46.81C57.35 46.33 54.79 43.93 54.79 43.93C54.79 43.93 52.24 45.21 52.24 45.21C52.24 45.21 41.00 40.95 36.90 40.10C32.80 39.25 27.64 40.10 27.64 40.10C27.64 40.10 31.37 35.31 33.07 33.71C34.77 32.11 36.00 31.47 37.86 30.51C39.72 29.56 41.80 28.60 44.25 27.96C46.70 27.32 45.26 26.79 52.56 26.68Z";

const GOLD_WAVE_PATH =
  "M27.96 43.93C31.26 43.50 33.97 43.19 39.46 44.57C44.94 45.95 55.64 50.91 60.86 52.24C66.08 53.57 68.00 52.82 70.76 52.56C73.53 52.29 77.47 50.64 77.47 50.64C77.47 50.64 75.72 53.46 73.64 54.79C71.56 56.12 68.05 57.88 65.01 58.62C61.98 59.37 58.62 59.53 55.43 59.26C52.24 59.00 49.25 57.83 45.85 57.03C42.44 56.23 37.86 54.84 34.99 54.47C32.11 54.10 30.73 54.42 28.60 54.79C26.47 55.16 24.28 55.80 22.21 56.71C20.13 57.61 18.00 58.84 16.14 60.22C14.28 61.61 13.00 62.46 11.03 65.01C9.06 67.57 4.32 75.56 4.32 75.56C4.32 75.56 4.96 68.53 6.24 65.01C7.51 61.50 9.75 57.45 11.99 54.47C14.22 51.49 16.99 48.88 19.65 47.12C22.31 45.37 24.66 44.36 27.96 43.93Z";

const LOWER_FIN_PATH =
  "M29.56 58.94C31.95 58.68 33.87 58.36 37.86 58.94C41.85 59.53 53.51 62.46 53.51 62.46C53.51 62.46 51.92 65.28 50.32 66.61C48.72 67.94 45.69 69.65 43.93 70.44C42.17 71.24 41.91 71.35 39.78 71.40C37.65 71.46 34.61 70.92 31.15 70.76C27.69 70.60 22.90 69.65 19.01 70.44C15.13 71.24 7.83 75.56 7.83 75.56C7.83 75.56 9.70 71.78 11.35 69.81C13.00 67.84 15.71 65.28 17.74 63.74C19.76 62.19 21.52 61.34 23.49 60.54C25.46 59.74 27.16 59.21 29.56 58.94Z";

export function FisherPEmblem({
  className = "h-9 w-11",
  inverted = false,
}) {
  const uid = useId();
  const eyeMaskId = `fisherp-eye-mask-${uid.replace(/:/g, "")}`;

  return (
    <svg
      viewBox="0 0 100 80"
      className={className}
      fill="none"
      aria-hidden="true"
      data-testid="fisherp-emblem"
    >
      <defs>
        <mask id={eyeMaskId}>
          <rect x="0" y="0" width="100" height="80" fill="white" />
          <circle cx="72.20" cy="33.39" r="2.85" fill="black" />
        </mask>
      </defs>
      <g className={inverted ? "text-[#F8F6F0]" : "text-[#10243A] dark:text-[#F8F6F0]"}>
        <path d={DORSAL_FIN_PATH} fill="currentColor" />
        <path d={FISH_HEAD_PATH} fill="currentColor" mask={`url(#${eyeMaskId})`} />
        <path d={LOWER_FIN_PATH} fill="currentColor" />
      </g>
      <path
        d={GOLD_WAVE_PATH}
        fill="currentColor"
        className={inverted ? "text-[#D4B477]" : "text-[#B8955A] dark:text-[#D4B477]"}
      />
    </svg>
  );
}

export default function BrandMark({
  to = "/",
  subtitle = "Seafood Trading Suite",
  size = "md",
  inverted = false,
  className = "",
}) {
  const emblemSize = size === "sm" ? "h-8 w-10" : "h-10 w-12";
  const titleSize = size === "sm" ? "text-lg" : "text-[22px]";

  const content = (
    <div className={`inline-flex items-center gap-2.5 pr-1 ${className}`}>
      <FisherPEmblem className={`${emblemSize} shrink-0`} inverted={inverted} />
      <div className="leading-none">
        <span
          className={`font-sans block font-extrabold tracking-tight ${titleSize} ${
            inverted ? "text-[#F8F6F0]" : "text-[#10243A] dark:text-[#F8F6F0]"
          }`}
        >
          Fisher<span className={inverted ? "text-[#D4B477]" : "text-[#B8955A] dark:text-[#D4B477]"}>P</span>
        </span>
        {subtitle ? (
          <span
            className={`mt-1 block text-[10px] font-semibold uppercase tracking-[0.18em] ${
              inverted ? "text-[#B3BFCC]" : "text-textSecondary"
            }`}
          >
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded-xl">
        {content}
      </Link>
    );
  }

  return content;
}
