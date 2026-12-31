'use client';

import { useState } from 'react';
import { Flame, Package, Shirt, X } from 'lucide-react';
import {
  canAffordUpgrade,
  getUpgradeCost,
  OUTFIT_PATINAS,
  SCARF_FINISHES,
  UPGRADE_DEFS,
} from '../../game/core/rules';
import type { OutfitPatina, SaveData, ScarfFinishId, UpgradeId } from '../../game/types';
import { modalBackdrop, modalCard } from './shared';

export function CampfireModal({
  save,
  onPurchase,
  onSetPatina,
  onSetScarf,
  onResupply,
  onClose,
}: {
  save: SaveData;
  onPurchase: (id: UpgradeId) => void;
  onSetPatina?: (patina: OutfitPatina) => void;
  onSetScarf?: (scarf: ScarfFinishId) => void;
  onResupply?: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'bench' | 'outfit'>('bench');
  const [resupplied, setResupplied] = useState(false);
  const available = Math.max(0, save.collectedShards.length - save.spentShards);
  const activePatina = save.patina ?? 'classic';
  const activeScarf = save.scarfFinish ?? 'crimson';
  const badges = save.shrineBadges ?? [];

  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Field Campfire Hub">
      <div className={modalCard}>
        <div className="flex items-start justify-between border-b border-[#d6b272]/25 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2 text-[#e69f4c] text-xs tracking-[0.2em] uppercase mb-1">
              <Flame className="w-4 h-4" />
              <span>Field Campfire</span>
            </div>
            <h2
              className="text-2xl tracking-[0.14em] text-[#f4ede0]"
              style={{ fontFamily: 'var(--font-display), serif' }}
            >
              {tab === 'bench' ? 'Gear Bench' : 'Outfit & Patina'}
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

        <div className="flex items-center gap-2 mb-4 border-b border-[#f4ede0]/10 pb-3">
          <button
            type="button"
            onClick={() => setTab('bench')}
            className={`px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.15em] uppercase cursor-pointer ${
              tab === 'bench'
                ? 'bg-[#d6b272] text-[#0d1014]'
                : 'border border-[#f4ede0]/20 text-[#d8ccb8] hover:text-[#f4ede0]'
            }`}
          >
            Gear Bench
          </button>
          <button
            type="button"
            onClick={() => setTab('outfit')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.15em] uppercase cursor-pointer ${
              tab === 'outfit'
                ? 'bg-[#d6b272] text-[#0d1014]'
                : 'border border-[#f4ede0]/20 text-[#d8ccb8] hover:text-[#f4ede0]'
            }`}
          >
            <Shirt className="w-3.5 h-3.5" />
            <span>Outfit Patina</span>
          </button>
          {onResupply && (
            <button
              type="button"
              disabled={resupplied}
              onClick={() => {
                onResupply();
                setResupplied(true);
              }}
              className={`ml-auto flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase cursor-pointer ${
                resupplied
                  ? 'border border-[#52c7c2]/30 text-[#52c7c2]/65 cursor-default'
                  : 'border border-[#52c7c2]/70 text-[#52c7c2] hover:bg-[#52c7c2]/15'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>{resupplied ? 'Packs Restocked' : 'Restock Ammo & Bandages'}</span>
            </button>
          )}
        </div>

        {tab === 'bench' ? (
          <div className="flex flex-col divide-y divide-[#f4ede0]/10">
            {UPGRADE_DEFS.map((def) => {
              const lvl = save.upgrades[def.id];
              const cost = getUpgradeCost(def.id, lvl);
              const affordable = canAffordUpgrade(available, def.id, lvl);
              const maxed = lvl >= def.maxLevel;
              return (
                <div key={def.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2">
            {OUTFIT_PATINAS.map((p) => {
              const selected = activePatina === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSetPatina?.(p.id)}
                  className={`p-4 text-left border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#d6b272] bg-[#d6b272]/12'
                      : 'border-[#f4ede0]/15 bg-[#151a20] hover:border-[#d6b272]/50'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <span
                      className="w-6 h-6 border border-[#f4ede0]/30 shrink-0"
                      style={{ backgroundColor: p.swatch }}
                    />
                    <div>
                      <div className="text-sm font-semibold text-[#f4ede0]">{p.name}</div>
                      <div className="text-[10px] tracking-[0.14em] uppercase text-[#a89c87]">{p.subtitle}</div>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#d6b272]">
                    {selected ? 'Equipped' : 'Equip Finish'}
                  </div>
                </button>
              );
            })}
            <div className="sm:col-span-3 pt-3 mt-1 border-t border-[#f4ede0]/10">
              <div className="text-[10px] tracking-[0.18em] uppercase text-[#d6b272] mb-2">
                Shrine Scarf Finishes
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SCARF_FINISHES.map((sf) => {
                  const unlocked = !sf.requiresShrine || badges.includes(sf.requiresShrine);
                  const equipped = activeScarf === sf.id;
                  return (
                    <button
                      key={sf.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSetScarf?.(sf.id)}
                      className={`p-3 text-left border transition-colors ${
                        equipped
                          ? 'border-[#52c7c2] bg-[#52c7c2]/12 cursor-pointer'
                          : unlocked
                          ? 'border-[#f4ede0]/15 bg-[#151a20] hover:border-[#52c7c2]/50 cursor-pointer'
                          : 'border-[#f4ede0]/10 bg-[#101318] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 mb-1">
                        <span
                          className="w-4 h-4 border border-[#f4ede0]/30 shrink-0"
                          style={{ backgroundColor: sf.colorHex }}
                        />
                        <span className="text-xs font-semibold text-[#f4ede0]">{sf.name}</span>
                      </div>
                      <div className="text-[10px] text-[#a89c87]">
                        {unlocked ? (equipped ? 'Equipped' : 'Equip Scarf') : sf.unlockHint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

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
