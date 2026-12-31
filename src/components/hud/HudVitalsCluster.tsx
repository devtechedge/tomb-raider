'use client';

import type { HudSnapshot } from '../../game/types';

interface HudVitalsClusterProps {
  hud: HudSnapshot;
}

export function HudVitalsCluster({ hud }: HudVitalsClusterProps) {
  const staminaPct = Math.max(0, Math.min(100, hud.stamina));
  const scannerRingRadius = 10;
  const scannerRingCirc = 2 * Math.PI * scannerRingRadius;
  const scannerRingOffset = scannerRingCirc * (1 - Math.max(0, Math.min(1, hud.scannerCooldownPct)));
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const focusPct = Math.max(0, Math.min(100, (hud.focus / hud.maxFocus) * 100));
  const lowHp = hpPct <= 30;

  return (
    <div
      className="fixed left-4 sm:left-16 w-[148px] sm:w-56 flex flex-col gap-1.5 sm:gap-2"
      style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-1.5 sm:gap-2">
          <span className="text-[9px] sm:text-[10px] font-semibold tracking-[0.18em] uppercase text-[#e6d7be]">HP</span>
          <span
            className="text-xl sm:text-2xl font-semibold leading-none font-mono tabular-nums text-[#f4ede0]"
            style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92)' }}
          >
            {hud.hp}
          </span>
        </div>
        {hud.focusCombo > 1 && (
          <span className="text-xs font-mono tabular-nums text-[#52c7c2] tracking-wider">
            {hud.focusCombo}x Combo
          </span>
        )}
      </div>
      <div className="relative h-2 bg-[#0b0e11]/90 border border-[#f4ede0]/25 overflow-hidden">
        <div className="absolute inset-y-0 left-0 bg-[#d98552]/75" style={{ width: `${ghostPct}%` }} />
        <div
          className="absolute inset-y-0 left-0"
          style={{ width: `${hpPct}%`, backgroundColor: lowHp ? '#cf4c3e' : '#f2eadc' }}
        />
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        <span className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#76e0d4] w-11 sm:w-12">Focus</span>
        <div className="flex-1 h-1.5 bg-[#0b0e11]/90 border border-[#52c7c2]/40 overflow-hidden">
          <div
            className="h-full"
            style={{
              width: `${focusPct}%`,
              backgroundColor: hud.focusActive ? '#f4cf78' : '#52c7c2',
            }}
          />
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[#e6d7be] w-4 text-right">F</span>
      </div>

      <div className="flex items-center gap-2">
        <span
          className="text-[10px] font-semibold tracking-[0.16em] uppercase w-11 sm:w-12"
          style={{ color: hud.staminaExhausted ? '#e87d5a' : '#d6b272' }}
        >
          Stam
        </span>
        <div className="flex-1 h-1 bg-[#0b0e11]/90 border border-[#d6b272]/30 overflow-hidden">
          <div
            className="h-full transition-colors duration-150"
            style={{
              width: `${staminaPct}%`,
              backgroundColor: hud.staminaExhausted ? '#cf523c' : '#d6b272',
            }}
          />
        </div>
        <div className="relative w-5 h-5 flex items-center justify-center shrink-0" title="Scanner Cooldown (Tab)">
          <svg viewBox="0 0 24 24" className="w-5 h-5 -rotate-90">
            <circle cx="12" cy="12" r={scannerRingRadius} fill="none" stroke="rgba(244,237,224,0.16)" strokeWidth="2" />
            <circle
              cx="12"
              cy="12"
              r={scannerRingRadius}
              fill="none"
              stroke={hud.scannerCooldownPct >= 0.99 ? '#52c7c2' : '#d6b272'}
              strokeWidth="2"
              strokeDasharray={scannerRingCirc}
              strokeDashoffset={scannerRingOffset}
            />
          </svg>
        </div>
      </div>

      <div className="flex items-center justify-between pt-0.5 pl-0.5 sm:pl-0 text-[10px] font-mono tracking-wider">
        <div className="flex items-center gap-1.5 text-[#e6d7be]">
          <span className="px-1 bg-[#0b0e11]/85 border border-[#d6b272]/40 text-[#d6b272]">H</span>
          <span>
            {hud.bandages ?? 3}/{hud.maxBandages ?? 4}
          </span>
          {(hud.bandageProgress ?? 0) > 0 && (
            <span className="w-12 h-1 bg-[#0b0e11]/90 border border-[#52c7c2]/40 overflow-hidden inline-block align-middle">
              <span
                className="block h-full bg-[#52c7c2]"
                style={{ width: `${Math.round((hud.bandageProgress ?? 0) * 100)}%` }}
              />
            </span>
          )}
        </div>
        {(hud.stealthState === 'caution' || hud.stealthState === 'combat' || hud.inCover) && (
          <span
            className="uppercase tracking-[0.14em]"
            style={{
              color:
                hud.stealthState === 'combat'
                  ? '#e86a4c'
                  : hud.stealthState === 'caution'
                  ? '#f4c052'
                  : '#76e0d4',
            }}
          >
            {hud.stealthState === 'combat'
              ? 'DETECTED'
              : hud.stealthState === 'caution'
              ? 'CAUTION'
              : 'HIDDEN'}
          </span>
        )}
      </div>
    </div>
  );
}
