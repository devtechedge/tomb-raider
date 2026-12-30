'use client';

import { Award, RotateCcw } from 'lucide-react';
import { formatTime } from '../../game/core/rules';
import type { RunStats } from '../../game/types';
import { modalBackdrop } from './shared';

export function RunSummaryModal({
  stats,
  onRestart,
  onTitle,
}: {
  stats: RunStats;
  onRestart: () => void;
  onTitle: () => void;
}) {
  const victory = stats.outcome === 'victory';
  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label={victory ? 'Vault Completed' : 'Expedition Fallen'}>
      <div className="w-full max-w-lg bg-[#111519] border border-[#d6b272]/50 p-8 text-[#f2ece1]">
        <div className="flex items-center gap-2.5 text-xs tracking-[0.22em] uppercase text-[#d6b272] mb-2">
          <Award className="w-4 h-4" />
          <span>{victory ? 'Astrolabe Aligned' : 'Expedition Ended'}</span>
        </div>
        <h2
          className="text-3xl tracking-[0.14em] text-[#f4ede0] mb-6"
          style={{ fontFamily: 'var(--font-display), serif' }}
        >
          {victory ? `${stats.medal.toUpperCase()} MEDAL` : 'FALLEN IN THE VAULT'}
        </h2>

        <div className="grid grid-cols-3 gap-4 border-y border-[#f4ede0]/12 py-5 mb-5 font-mono tabular-nums">
          <div>
            <div className="text-[10px] tracking-[0.16em] uppercase text-[#a89c87] mb-1">
              Time {stats.isNewBestTime && <span className="text-[#f4cf78] ml-1">BEST</span>}
            </div>
            <div className="text-lg text-[#f4ede0]">{formatTime(stats.clearTimeSec)}</div>
          </div>
          <div>
            <div className="text-[10px] tracking-[0.16em] uppercase text-[#a89c87] mb-1">Relics</div>
            <div className="text-lg text-[#d6b272]">
              {stats.relicsFound}/{stats.totalRelics}
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-[0.16em] uppercase text-[#a89c87] mb-1">
              {victory ? 'Max Combo' : 'Boss HP'}
            </div>
            <div className="text-lg text-[#52c7c2]">
              {victory ? `${stats.maxFocusCombo}x` : `${stats.bossHpRemainingPct}%`}
            </div>
          </div>
        </div>

        {stats.zoneSplits && (stats.zoneSplits.zone1 !== null || stats.zoneSplits.zone2 !== null || stats.zoneSplits.zone3 !== null) && (
          <div className="grid grid-cols-3 gap-3 pb-4 mb-4 border-b border-[#f4ede0]/10 font-mono tabular-nums text-xs">
            <div>
              <div className="text-[9px] tracking-[0.16em] uppercase text-[#8f8472]">Zone I</div>
              <div className="text-[#e6d7be]">{stats.zoneSplits.zone1 !== null ? formatTime(stats.zoneSplits.zone1) : '—'}</div>
            </div>
            <div>
              <div className="text-[9px] tracking-[0.16em] uppercase text-[#8f8472]">Zone II</div>
              <div className="text-[#e6d7be]">{stats.zoneSplits.zone2 !== null ? formatTime(stats.zoneSplits.zone2) : '—'}</div>
            </div>
            <div>
              <div className="text-[9px] tracking-[0.16em] uppercase text-[#8f8472]">Zone III</div>
              <div className="text-[#e6d7be]">{stats.zoneSplits.zone3 !== null ? formatTime(stats.zoneSplits.zone3) : '—'}</div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-[#b8ab96] mb-3">
          <span>Damage Taken: {stats.damageTaken}</span>
          <span>Defeated: {stats.enemiesDefeated}</span>
          <span className="capitalize">{stats.combatDifficulty} · {stats.puzzleDifficulty}</span>
        </div>

        {((stats.silentTakedowns ?? 0) > 0 ||
          (stats.trapKills ?? 0) > 0 ||
          (stats.pillarStaggers ?? 0) > 0 ||
          (stats.arrowsRecovered ?? 0) > 0) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#d6b272] mb-6">
            {(stats.silentTakedowns ?? 0) > 0 && <span>Silent: {stats.silentTakedowns}</span>}
            {(stats.trapKills ?? 0) > 0 && <span>Traps: {stats.trapKills}</span>}
            {(stats.pillarStaggers ?? 0) > 0 && <span>Pillars: {stats.pillarStaggers}</span>}
            {(stats.arrowsRecovered ?? 0) > 0 && <span>Arrows: {stats.arrowsRecovered}</span>}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="flex-1 flex items-center justify-center gap-2 py-3 text-xs font-semibold tracking-[0.2em] uppercase bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{victory ? 'Run Again' : 'Try Again'}</span>
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="px-5 py-3 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f4ede0] hover:border-[#d6b272] cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
}
