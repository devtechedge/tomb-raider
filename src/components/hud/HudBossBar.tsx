'use client';

import type { HudSnapshot } from '../../game/types';

interface HudBossBarProps {
  boss: NonNullable<HudSnapshot['boss']>;
}

export function HudBossBar({ boss }: HudBossBarProps) {
  return (
    <div className="fixed top-24 sm:top-13 left-1/2 -translate-x-1/2 w-[min(460px,82vw)] flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-xs tracking-[0.2em] uppercase text-[#f4ede0]">
        <span style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
          {boss.name}
        </span>
        <span className="font-mono tabular-nums text-[11px] text-[#e6b25c]">
          {boss.finisherReady
            ? 'FINISHER [E]'
            : boss.staggered
            ? 'VENTS EXPOSED'
            : `PHASE ${boss.phase}`}
        </span>
      </div>
      <div className="h-2 bg-[#0b0e11]/85 border border-[#d6b272]/45 overflow-hidden">
        <div
          className="h-full transition-all duration-150"
          style={{
            width: `${(boss.hp / boss.maxHp) * 100}%`,
            backgroundColor: boss.staggered ? '#52c7c2' : '#d68238',
          }}
        />
      </div>
    </div>
  );
}
