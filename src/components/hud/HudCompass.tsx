'use client';

import type { MutableRefObject } from 'react';

export const COMPASS_POINTS: { deg: number; label: string; major: boolean }[] = [
  { deg: 0, label: 'N', major: true },
  { deg: 45, label: 'NE', major: false },
  { deg: 90, label: 'E', major: true },
  { deg: 135, label: 'SE', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 225, label: 'SW', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 315, label: 'NW', major: false },
];

export function wrapDegDelta(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

interface HudCompassProps {
  cardRefs: MutableRefObject<(HTMLSpanElement | null)[]>;
  objRef: MutableRefObject<HTMLSpanElement | null>;
  cfRef: MutableRefObject<HTMLSpanElement | null>;
  waypointRef?: MutableRefObject<HTMLSpanElement | null>;
}

export function HudCompass({ cardRefs, objRef, cfRef, waypointRef }: HudCompassProps) {
  return (
    <div
      aria-hidden="true"
      className="fixed top-14 sm:top-4 left-1/2 -translate-x-1/2 w-[220px] sm:w-[300px] h-6 pointer-events-none overflow-hidden"
      style={{
        background:
          'linear-gradient(90deg, rgba(11,14,18,0) 0%, rgba(11,14,18,0.66) 18%, rgba(11,14,18,0.66) 82%, rgba(11,14,18,0) 100%)',
      }}
    >
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#d6b272]/40 to-transparent" />
      <div className="absolute left-1/2 -translate-x-1/2 bottom-0 w-px h-2 bg-[#f4ede0]/75" />
      {COMPASS_POINTS.map((pt, idx) => (
        <span
          key={pt.label}
          ref={(el) => {
            cardRefs.current[idx] = el;
          }}
          className={`absolute top-0.5 -translate-x-1/2 font-mono tracking-wider leading-none ${
            pt.major ? 'text-[11px] font-semibold text-[#f4ede0]' : 'text-[9px] text-[#d6b272]/80'
          }`}
          style={{
            left: '50%',
            opacity: 0,
            textShadow: '0 1px 3px rgba(0,0,0,0.9)',
          }}
        >
          {pt.label}
        </span>
      ))}
      <span
        ref={objRef}
        className="absolute bottom-0.5 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#e6b25c] border border-[#0b0e11]"
        style={{ left: '50%', opacity: 0.9 }}
      />
      <span
        ref={cfRef}
        className="absolute bottom-1 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#52c7c2]"
        style={{ left: '50%', opacity: 0 }}
      />
      <span
        ref={waypointRef}
        className="absolute bottom-0.5 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#52c7c2] border border-[#f4ede0]"
        style={{ left: '50%', opacity: 0 }}
      />
    </div>
  );
}
