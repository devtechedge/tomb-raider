'use client';

import { useState } from 'react';
import { BookOpen, ShieldAlert, X } from 'lucide-react';
import {
  CHRONICLE_RELICS,
  ENEMY_DOSSIER,
  TOTAL_SHARDS,
  ZONE_METADATA,
} from '../../game/core/rules';
import type { SaveData, ZoneId } from '../../game/types';
import { modalBackdrop, modalCard } from './shared';

function RelicSketch({ index, found }: { index: number; found: boolean }) {
  const stroke = found ? '#d6b272' : '#4a463f';
  const accent = found ? '#52c7c2' : '#32302b';
  return (
    <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
      {index % 3 === 0 && (
        <>
          <rect x="11" y="8" width="26" height="32" rx="2" fill="none" stroke={stroke} strokeWidth="1.8" />
          <line x1="17" y1="16" x2="31" y2="16" stroke={accent} strokeWidth="1.4" />
          <line x1="17" y1="23" x2="29" y2="23" stroke={stroke} strokeWidth="1.3" />
          <circle cx="24" cy="32" r="3.5" fill="none" stroke={accent} strokeWidth="1.4" />
        </>
      )}
      {index % 3 === 1 && (
        <>
          <circle cx="24" cy="24" r="14" fill="none" stroke={stroke} strokeWidth="1.8" />
          <circle cx="24" cy="24" r="7" fill="none" stroke={accent} strokeWidth="1.4" />
          <line x1="24" y1="6" x2="24" y2="42" stroke={stroke} strokeWidth="1.2" />
          <line x1="6" y1="24" x2="42" y2="24" stroke={stroke} strokeWidth="1.2" />
        </>
      )}
      {index % 3 === 2 && (
        <>
          <polygon points="24,6 38,24 24,42 10,24" fill="none" stroke={stroke} strokeWidth="1.8" />
          <polygon points="24,14 31,24 24,34 17,24" fill="none" stroke={accent} strokeWidth="1.4" />
        </>
      )}
    </svg>
  );
}

export function RelicsModal({ save, onClose }: { save: SaveData; onClose: () => void }) {
  const [tab, setTab] = useState<'artifacts' | 'dossier'>('artifacts');
  const zones: ZoneId[] = ['zone1', 'zone2', 'zone3'];

  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Field Journal and Codex">
      <div className={modalCard}>
        <div className="flex items-start justify-between border-b border-[#d6b272]/25 pb-4 mb-4">
          <div>
            <h2
              className="text-xl tracking-[0.2em] text-[#f4ede0]"
              style={{ fontFamily: 'var(--font-display), serif' }}
            >
              FIELD JOURNAL & CODEX
            </h2>
            <p className="text-xs font-mono tabular-nums text-[#d6b272] mt-1">
              {save.discoveredRelics.length} / {CHRONICLE_RELICS.length} Relics · {save.collectedShards.length} / {TOTAL_SHARDS} Shards
            </p>
          </div>
          <button
            type="button"
            aria-label="Close journal"
            onClick={onClose}
            className="p-2 text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 mb-4">
          <button
            type="button"
            onClick={() => setTab('artifacts')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.15em] uppercase cursor-pointer ${
              tab === 'artifacts'
                ? 'bg-[#d6b272] text-[#0d1014]'
                : 'border border-[#f4ede0]/20 text-[#d8ccb8] hover:text-[#f4ede0]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Artifacts</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('dossier')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.15em] uppercase cursor-pointer ${
              tab === 'dossier'
                ? 'bg-[#d6b272] text-[#0d1014]'
                : 'border border-[#f4ede0]/20 text-[#d8ccb8] hover:text-[#f4ede0]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Enemy Dossier</span>
          </button>
        </div>

        {tab === 'artifacts' ? (
          <>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {zones.map((z) => {
                const zTotal = CHRONICLE_RELICS.filter((r) => r.zone === z).length;
                const zFound = CHRONICLE_RELICS.filter(
                  (r) => r.zone === z && save.discoveredRelics.includes(r.id)
                ).length;
                return (
                  <div key={z} className="px-3 py-2 border border-[#d6b272]/15 bg-[#12161b]">
                    <div className="text-[10px] tracking-[0.14em] uppercase text-[#a89c87] truncate">
                      {ZONE_METADATA[z].subtitle}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs font-mono text-[#f4ede0]">
                      <span>{zFound}/{zTotal}</span>
                      <div className="w-14 h-1 bg-[#2a2f36] overflow-hidden">
                        <div
                          className="h-full bg-[#d6b272]"
                          style={{ width: `${(zFound / Math.max(1, zTotal)) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {CHRONICLE_RELICS.map((r, idx) => {
                const found = save.discoveredRelics.includes(r.id);
                return (
                  <div key={r.id} className="p-3.5 border border-[#d6b272]/20 bg-[#151a20] flex flex-col gap-2">
                    <div className="flex items-start gap-2.5">
                      <RelicSketch index={idx} found={found} />
                      <div className="min-w-0">
                        <div className="text-[9px] tracking-[0.14em] uppercase text-[#a89c87]">
                          {ZONE_METADATA[r.zone].subtitle}
                        </div>
                        <h3 className={`text-sm font-semibold leading-tight ${found ? 'text-[#f4ede0]' : 'text-[#6e6559]'}`}>
                          {found ? r.name : 'Undiscovered'}
                        </h3>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#cbbda4] leading-relaxed">
                      {found ? r.inscription : 'Explore high ledges, flooded alcoves, and hidden vaults.'}
                    </p>
                    {found && <div className="text-[10px] font-mono text-[#d6b272] mt-auto">{r.era}</div>}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {ENEMY_DOSSIER.map((entry) => (
              <div
                key={entry.kind}
                className={`p-4 border bg-[#151a20] ${
                  entry.threat === 'Apex'
                    ? 'sm:col-span-2 border-[#d66842]/45'
                    : 'border-[#d6b272]/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#f4ede0] tracking-wide">{entry.title}</h3>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.12em] ${
                      entry.threat === 'Apex'
                        ? 'bg-[#d66842]/25 text-[#f4a288]'
                        : entry.threat === 'High'
                        ? 'bg-[#d6b272]/20 text-[#f4d38c]'
                        : 'bg-[#52c7c2]/15 text-[#7de0db]'
                    }`}
                  >
                    {entry.threat}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#52c7c2] mt-1.5">
                  Weakness: {entry.weakness}
                </div>
                <p className="text-xs text-[#cbbda4] mt-2 leading-relaxed">{entry.notes}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
