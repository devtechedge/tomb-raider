'use client';

import { X } from 'lucide-react';
import { CHRONICLE_RELICS, TOTAL_SHARDS, ZONE_METADATA } from '../../game/core/rules';
import type { SaveData } from '../../game/types';
import { modalBackdrop, modalCard } from './shared';

export function RelicsModal({ save, onClose }: { save: SaveData; onClose: () => void }) {
  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Chronicle Relics Codex">
      <div className={modalCard}>
        <div className="flex items-start justify-between border-b border-[#d6b272]/25 pb-4 mb-5">
          <div>
            <h2
              className="text-xl tracking-[0.2em] text-[#f4ede0]"
              style={{ fontFamily: 'var(--font-display), serif' }}
            >
              CHRONICLE RELICS
            </h2>
            <p className="text-xs font-mono tabular-nums text-[#d6b272] mt-1">
              {save.discoveredRelics.length} / {CHRONICLE_RELICS.length} Recovered · {save.collectedShards.length} / {TOTAL_SHARDS} Shards
            </p>
          </div>
          <button
            type="button"
            aria-label="Close relics"
            onClick={onClose}
            className="p-2 text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CHRONICLE_RELICS.map((r) => {
            const found = save.discoveredRelics.includes(r.id);
            return (
              <div key={r.id} className="p-4 border border-[#d6b272]/20 bg-[#151a20]">
                <div className="text-[10px] tracking-[0.16em] uppercase text-[#a89c87] mb-1">
                  {ZONE_METADATA[r.zone].subtitle}
                </div>
                <h3 className={`text-sm font-semibold ${found ? 'text-[#f4ede0]' : 'text-[#6e6559]'}`}>
                  {found ? r.name : 'Undiscovered Artifact'}
                </h3>
                <p className="text-[11px] text-[#cbbda4] mt-1.5 leading-relaxed">
                  {found ? r.inscription : 'Explore high ledges, flooded alcoves, and hidden vaults.'}
                </p>
                {found && <div className="text-[10px] font-mono text-[#d6b272] mt-2">{r.era}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
