'use client';

import { Camera, Map as MapIcon, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { formatSplitDelta, formatTime } from '../../game/core/rules';
import type { HudSnapshot } from '../../game/types';

interface HudTopBarProps {
  hud: HudSnapshot;
  muted: boolean;
  showTimer: boolean;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onPhotoMode: () => void;
  onOpenMap: () => void;
}

export function HudTopBar({
  hud,
  muted,
  showTimer,
  onPause,
  onRestart,
  onToggleMute,
  onPhotoMode,
  onOpenMap,
}: HudTopBarProps) {
  return (
    <>
      {/* Cluster 1 (Top-Left): Zone heading + optional Split Timer + Objective progress */}
      <div className="fixed top-4 sm:top-5 left-3.5 sm:left-6 max-w-[165px] sm:max-w-none flex flex-col gap-0.5 sm:gap-1">
        <div
          className="text-[9.5px] sm:text-xs font-semibold tracking-[0.11em] sm:tracking-[0.22em] text-[#f4ede0] uppercase leading-tight truncate sm:overflow-visible"
          style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
        >
          {hud.zoneTitle}
        </div>
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-[#d6b272]"
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
        >
          {showTimer && <span>{formatTime(hud.elapsedSec)}</span>}
          {showTimer && hud.splitDeltaSec !== null && hud.splitDeltaSec !== undefined && (
            <span
              className="text-[9.5px] sm:text-[10px]"
              style={{ color: hud.splitDeltaSec <= 0 ? '#52c7c2' : '#e6a25c' }}
            >
              {formatSplitDelta(hud.splitDeltaSec)}
            </span>
          )}
          {showTimer && <span aria-hidden="true">·</span>}
          <span>
            Relics {hud.relicsFound}/{hud.totalRelics}
          </span>
          {hud.zone === 'zone2' && !hud.zone2Solved && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Prisms {hud.mirrorsAligned}/{hud.mirrorsTotal}
              </span>
            </>
          )}
          {hud.zone === 'zone3' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Rings {hud.astrolabeProgress}/3
              </span>
            </>
          )}
        </div>
      </div>

      {/* Cluster 2 (Top-Right): Compact square utility icon buttons */}
      <div className="fixed top-4 sm:top-5 right-3 sm:right-6 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        <button
          type="button"
          aria-label="Zone Map (M)"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenMap();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <MapIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          aria-label="Photo Mode"
          onClick={(e) => {
            e.currentTarget.blur();
            onPhotoMode();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
        </button>
        <button
          type="button"
          aria-label="Restart expedition"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          aria-label="Pause game"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>
    </>
  );
}
