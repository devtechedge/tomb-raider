'use client';

import type { SaveData } from '../game/types';
import { canContinueFromCheckpoint, formatTime } from '../game/core/rules';

const ZONE_BADGE: Record<'zone1' | 'zone2' | 'zone3', string> = {
  zone1: 'ZONE I · SLUICE',
  zone2: 'ZONE II · CISTERN',
  zone3: 'ZONE III · ASTROLABE',
};

interface MainMenuProps {
  save: SaveData;
  onPlay: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
  onOpenRelics: () => void;
}

export default function MainMenu({ save, onPlay, onContinue, onOpenSettings, onOpenRelics }: MainMenuProps) {
  const hasContinue = canContinueFromCheckpoint(save);
  const continueZoneLabel = save.checkpoint ? ZONE_BADGE[save.checkpoint.zone] : '';

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(10,12,15,0.78) 0%, rgba(10,12,15,0.42) 38%, rgba(10,12,15,0.0) 72%)',
      }}
    >
      {/* Left-third negative-space lockup */}
      <div className="flex flex-1 items-center px-8 sm:px-14 lg:px-20">
        <div className="max-w-md pointer-events-auto">
          {/* Bespoke inline SVG astrolabe emblem lockup */}
          <svg
            viewBox="0 0 360 112"
            className="w-[300px] sm:w-[348px] h-auto mb-3 overflow-visible"
            aria-label="VESPERA: The Sunken Astrolabe"
          >
            <g transform="translate(36, 48)">
              <circle cx="0" cy="0" r="28" fill="none" stroke="#d6b272" strokeWidth="1.4" opacity="0.85" />
              <ellipse
                cx="0"
                cy="0"
                rx="28"
                ry="11"
                fill="none"
                stroke="#d6b272"
                strokeWidth="1.1"
                transform="rotate(-28)"
                opacity="0.7"
              />
              <ellipse
                cx="0"
                cy="0"
                rx="28"
                ry="11"
                fill="none"
                stroke="#52c7c2"
                strokeWidth="0.9"
                transform="rotate(28)"
                opacity="0.65"
              />
              <polygon points="0,-10 7,0 0,10 -7,0" fill="#d6b272" />
              <circle cx="0" cy="0" r="2.2" fill="#0b0e11" />
            </g>
            <text
              x="82"
              y="56"
              fill="#f4ede0"
              fontSize="44"
              letterSpacing="10"
              fontWeight="600"
              style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
            >
              VESPERA
            </text>
            <line x1="84" y1="68" x2="328" y2="68" stroke="#d6b272" strokeWidth="0.8" opacity="0.55" />
            <text
              x="84"
              y="88"
              fill="#d6b272"
              fontSize="12.5"
              letterSpacing="4.6"
              fontWeight="500"
              style={{ fontFamily: 'var(--font-body), sans-serif' }}
            >
              THE SUNKEN ASTROLABE
            </text>
          </svg>

          {/* Primary Actions */}
          <div className="mt-8 flex flex-col gap-3 w-60">
            {hasContinue ? (
              <>
                <button
                  type="button"
                  data-continue="true"
                  onClick={onContinue}
                  className="group flex flex-col items-start px-6 py-3 bg-[#d6b272] hover:bg-[#e5c589] text-[#111316] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4ede0]"
                >
                  <div className="w-full flex items-center justify-between text-sm font-semibold tracking-[0.22em]">
                    <span>CONTINUE</span>
                    <span aria-hidden="true" className="text-base leading-none transition-transform group-hover:translate-x-1">
                      →
                    </span>
                  </div>
                  <span className="mt-0.5 text-[10px] font-mono tracking-[0.14em] text-[#2c2214]">
                    {continueZoneLabel}
                  </span>
                </button>
                <button
                  type="button"
                  data-start="true"
                  onClick={onPlay}
                  className="flex items-center justify-between px-6 py-2.5 text-xs font-medium tracking-[0.2em] text-[#f4ede0] bg-[#0b0e11]/75 border border-[#d6b272]/45 hover:border-[#d6b272] transition-colors cursor-pointer"
                >
                  <span>NEW EXPEDITION</span>
                  <span aria-hidden="true" className="text-sm leading-none text-[#d6b272]">→</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onPlay}
                className="group flex items-center justify-between px-6 py-3.5 text-sm font-semibold tracking-[0.22em] text-[#111316] bg-[#d6b272] hover:bg-[#e5c589] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4ede0]"
              >
                <span>PLAY</span>
                <span aria-hidden="true" className="text-base leading-none transition-transform group-hover:translate-x-1">
                  →
                </span>
              </button>
            )}

            <div className="flex items-center gap-6 pt-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-xs font-medium tracking-[0.2em] text-[#dfd5c5] hover:text-[#d6b272] transition-colors cursor-pointer border-b border-transparent hover:border-[#d6b272] pb-0.5 whitespace-nowrap"
              >
                SETTINGS
              </button>
              <button
                type="button"
                onClick={onOpenRelics}
                className="text-xs font-medium tracking-[0.2em] text-[#dfd5c5] hover:text-[#d6b272] transition-colors cursor-pointer border-b border-transparent hover:border-[#d6b272] pb-0.5 whitespace-nowrap"
              >
                RELICS ({save.discoveredRelics.length}/9)
              </button>
            </div>

            {save.bestClearTimeSec !== null && (
              <p className="mt-3 text-xs text-[#cbbda4] font-mono tabular-nums tracking-wider">
                Best {formatTime(save.bestClearTimeSec)} · {save.bestMedal.toUpperCase()}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Single flat borderless control hint line in bottom safe margin */}
      <div
        className="hidden sm:block px-8 sm:px-14 lg:px-20 pt-10 pb-7"
        style={{
          background:
            'linear-gradient(0deg, rgba(9,11,14,0.78) 0%, rgba(9,11,14,0.0) 100%)',
        }}
      >
        <p className="text-[10.5px] tracking-[0.08em] text-[#ece1cd] font-medium whitespace-nowrap overflow-hidden text-ellipsis" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
          WASD Move · Mouse Look · Space Jump · Shift Sprint/Dodge · Alt Dodge · C Crouch · Q Shoulder · R Reload · 1–3 Weapons · E Interact · F Focus · Tab Scan · P Photo · Esc Pause
        </p>
      </div>
    </div>
  );
}
