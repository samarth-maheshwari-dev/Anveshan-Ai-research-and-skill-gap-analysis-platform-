import type { SVGProps } from "react";

/**
 * Anveshan's own hairline icon set for the landing page: 20px grid, 1.4 stroke, round joins, currentColor.
 * Drawn to sit next to the display serif — fewer strokes, no filled blobs.
 */
type P = SVGProps<SVGSVGElement>;

function Svg({ children, className, ...rest }: P) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className ?? "size-5"}
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconArrow = (p: P) => (
  <Svg {...p}>
    <path d="M3 10h13.5M12 5.5 16.5 10 12 14.5" />
  </Svg>
);

export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 10.5 8 14l7.5-8" />
  </Svg>
);

export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle cx="8.75" cy="8.75" r="5.25" />
    <path d="m12.75 12.75 3.75 3.75" />
  </Svg>
);

export const IconChevron = (p: P) => (
  <Svg {...p}>
    <path d="m5.5 8 4.5 4.5L14.5 8" />
  </Svg>
);

/** Supported: a closed ring with a check — the proof is complete. */
export const IconSupported = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7" />
    <path d="m7 10.25 2 2 4-4.25" />
  </Svg>
);

/** Weak: a ring only half filled — some proof, not enough. */
export const IconWeak = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7" />
    <path d="M3 10a7 7 0 0 0 14 0Z" fill="currentColor" fillOpacity={0.35} stroke="none" />
  </Svg>
);

/** Conflicting: two sources pulling in opposite directions. */
export const IconConflict = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 7.25h12M12.5 4.25l3 3-3 3M16.5 12.75h-12M7.5 9.75l-3 3 3 3" />
  </Svg>
);

/** No source: an open, dashed ring with nothing inside. */
export const IconUnknown = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7" strokeDasharray="2.2 2.6" />
    <circle cx="10" cy="10" r="0.9" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconBook = (p: P) => (
  <Svg {...p}>
    <path d="M10 5.5C8.5 4.3 6.25 4 3.5 4.25v11c2.75-.25 5 .05 6.5 1.25 1.5-1.2 3.75-1.5 6.5-1.25v-11C13.75 4 11.5 4.3 10 5.5Zm0 0v11" />
  </Svg>
);

export const IconPaper = (p: P) => (
  <Svg {...p}>
    <path d="M5 2.75h6.5L15 6.25v11H5z" />
    <path d="M11.25 2.75v3.75H15M7.5 10h5M7.5 13h3.5" />
  </Svg>
);

export const IconArticle = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="14" height="12" rx="1.5" />
    <path d="M6 7.5h3.5v3H6zM12 7.5h2M12 10.5h2M6 13.25h8" />
  </Svg>
);

export const IconGlobe = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7" />
    <path d="M3 10h14M10 3c2 2.2 2.8 4.5 2.8 7s-.8 4.8-2.8 7c-2-2.2-2.8-4.5-2.8-7S8 5.2 10 3Z" />
  </Svg>
);
