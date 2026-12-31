'use client';

import { ARROW_TYPE_DEFS, WEAPON_DEFS } from '../../game/core/rules';
import type { HudSnapshot, WeaponId } from '../../game/types';

interface HudWeaponClusterProps {
  hud: HudSnapshot;
  onSelectWeapon: (id: WeaponId) => void;
  onCycleArrowType?: () => void;
}

export function HudWeaponCluster({ hud, onSelectWeapon, onCycleArrowType }: HudWeaponClusterProps) {
  const activeWeaponDef = WEAPON_DEFS[hud.activeWeapon];
  const activeWeaponState = hud.weapons[hud.activeWeapon];
  const activeArrowDef = ARROW_TYPE_DEFS[hud.activeArrowType ?? 'standard'];

  return (
    <div
      className="fixed right-3 sm:right-6 flex flex-col items-end gap-1 sm:gap-1.5"
      style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="flex items-baseline gap-1.5 sm:gap-2" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92)' }}>
        <span className="hidden sm:inline text-[11px] font-medium tracking-[0.14em] uppercase text-[#e6d7be]">
          {activeWeaponDef.name}
        </span>
        <span className="text-xl sm:text-2xl font-semibold leading-none font-mono tabular-nums text-[#f4ede0]">
          {activeWeaponState.reloading ? 'RLD' : activeWeaponState.ammo}
        </span>
        <span className="text-[11px] sm:text-xs font-mono tabular-nums text-[#e6bf78]">/{activeWeaponState.reserve}</span>
      </div>
      {activeWeaponState.reloading && (
        <div className="w-36 h-1 bg-[#0b0e11]/90 border border-[#d6b272]/40 overflow-hidden">
          <div
            className="h-full bg-[#d6b272]"
            style={{ width: `${Math.max(0, Math.min(100, hud.reloadProgress * 100))}%` }}
          />
        </div>
      )}
      <div className="flex items-center gap-1.5 pointer-events-auto">
        {hud.activeWeapon === 'bow' && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleArrowType?.();
            }}
            className="px-2 py-1 text-[10px] font-mono font-semibold tracking-wider uppercase cursor-pointer border bg-[#0b0e11]/85"
            style={{ borderColor: activeArrowDef.color, color: activeArrowDef.color }}
            title="Cycle Arrow Type"
          >
            {activeArrowDef.shortLabel}
          </button>
        )}
        {(['pistols', 'bow', 'scattergun'] as WeaponId[]).map((wid, idx) => {
          const active = hud.activeWeapon === wid;
          return (
            <button
              key={wid}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectWeapon(wid);
              }}
              className={`px-2 py-1 text-[10px] font-mono tracking-wider cursor-pointer transition-colors ${
                active
                  ? 'bg-[#d6b272] text-[#0b0e11] font-semibold'
                  : 'bg-[#0b0e11]/75 text-[#d8ccb8] border border-[#d6b272]/25 hover:border-[#d6b272]/70'
              }`}
            >
              {idx + 1} {wid === 'pistols' ? 'K9' : wid === 'bow' ? 'BOW' : 'SG'}
            </button>
          );
        })}
        <span
          className="hidden sm:inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-mono bg-[#0b0e11]/75 border border-[#d6b272]/25"
          style={{
            color: (hud.distractionCooldownPct ?? 1) >= 0.99 ? '#e6d7be' : '#7a7164',
          }}
          title="Toss Distraction Pebble (G)"
        >
          G
        </span>
      </div>
    </div>
  );
}
