'use client';

import { Flame, X } from 'lucide-react';
import { canAffordUpgrade, getUpgradeCost, UPGRADE_DEFS } from '../../game/core/rules';
import type { SaveData, UpgradeId } from '../../game/types';
import { modalBackdrop, modalCard } from './shared';

export function CampfireModal({
  save,
  onPurchase,
  onClose,
}: {
  save: SaveData;
  onPurchase: (id: UpgradeId) => void;
  onClose: () => void;
}) {
  const available = Math.max(0, save.collectedShards.length - save.spentShards);
  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Field Campfire Upgrades">
      <div className={modalCard}>
        <div className="flex items-start justify-between border-b border-[#d6b272]/25 pb-4 mb-5">
          <div>
            <div className="flex items-center gap-2 text-[#e69f4c] text-xs tracking-[0.2em] uppercase mb-1">
              <Flame className="w-4 h-4" />
              <span>Field Campfire</span>
            </div>
            <h2
              className="text-2xl tracking-[0.14em] text-[#f4ede0]"
              style={{ fontFamily: 'var(--font-display), serif' }}
            >
              Gear Bench
            </h2>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="text-[10px] tracking-[0.18em] uppercase text-[#cbbda4]">Orrery Shards</div>
              <div className="text-2xl font-mono tabular-nums text-[#52c7c2]">{available}</div>
            </div>
            <button
              type="button"
              aria-label="Close campfire"
              onClick={onClose}
              className="p-2 text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col divide-y divide-[#f4ede0]/10">
          {UPGRADE_DEFS.map((def) => {
            const lvl = save.upgrades[def.id];
            const cost = getUpgradeCost(def.id, lvl);
            const affordable = canAffordUpgrade(available, def.id, lvl);
            const maxed = lvl >= def.maxLevel;
            return (
              <div key={def.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-baseline gap-3">
                    <h3 className="text-sm font-semibold text-[#f4ede0] tracking-wide">{def.name}</h3>
                    <span className="text-[11px] font-mono text-[#d6b272]">
                      Rank {lvl}/{def.maxLevel}
                    </span>
                  </div>
                  <p className="text-xs text-[#b8ab96] mt-1">{def.description}</p>
                  <p className="text-[11px] font-mono text-[#52c7c2] mt-1">{def.statLabel(lvl)}</p>
                </div>
                <button
                  type="button"
                  disabled={maxed || !affordable}
                  onClick={() => onPurchase(def.id)}
                  className={`px-4 py-2 text-xs font-semibold tracking-[0.15em] uppercase whitespace-nowrap shrink-0 cursor-pointer ${
                    maxed
                      ? 'border border-[#d6b272]/25 text-[#d6b272]/60 cursor-default'
                      : affordable
                      ? 'bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589]'
                      : 'border border-[#f4ede0]/15 text-[#7a7164] cursor-not-allowed'
                  }`}
                >
                  {maxed ? 'Maxed' : `Craft · ${cost} Shard${cost === 1 ? '' : 's'}`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-xs font-semibold tracking-[0.18em] uppercase border border-[#d6b272]/50 text-[#f4ede0] hover:border-[#d6b272] cursor-pointer"
          >
            Stand Up
          </button>
        </div>
      </div>
    </div>
  );
}
