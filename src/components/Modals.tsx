'use client';

import { useState } from 'react';
import { X, Flame, Award, RotateCcw, Camera, Trash2, Map as MapIcon } from 'lucide-react';
import type { ZoneMapSnapshot } from '../game/core/GameEngine';
import {
  canAffordUpgrade,
  CHRONICLE_RELICS,
  formatTime,
  getUpgradeCost,
  TOTAL_SHARDS,
  UPGRADE_DEFS,
  ZONE_METADATA,
} from '../game/core/rules';
import type {
  CombatDifficulty,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  InputTriggerMode,
  PuzzleDifficulty,
  RunStats,
  SaveData,
  UpgradeId,
} from '../game/types';

const modalBackdrop = 'fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-[#080a0d]/80';
const modalCard =
  'w-full max-w-2xl bg-[#111519] border border-[#d6b272]/40 text-[#f2ece1] p-5 sm:p-6 max-h-[90vh] overflow-y-auto';

export function PauseModal({
  onResume,
  onReloadCheckpoint,
  canReloadCheckpoint,
  onMap,
  onSettings,
  onRelics,
  onPhoto,
  onRestart,
  onTitle,
}: {
  onResume: () => void;
  onReloadCheckpoint: () => void;
  canReloadCheckpoint: boolean;
  onMap: () => void;
  onSettings: () => void;
  onRelics: () => void;
  onPhoto: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Game Paused">
      <div className="w-full max-w-sm bg-[#111519] border border-[#d6b272]/40 p-7 text-[#f2ece1]">
        <h2
          className="text-xl tracking-[0.22em] text-[#f4ede0] mb-6"
          style={{ fontFamily: 'var(--font-display), serif' }}
        >
          PAUSED
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 text-xs font-semibold tracking-[0.2em] uppercase bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589] cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            disabled={!canReloadCheckpoint}
            onClick={onReloadCheckpoint}
            className={`w-full py-2.5 text-xs tracking-[0.18em] uppercase border ${
              canReloadCheckpoint
                ? 'border-[#52c7c2]/45 text-[#9debe6] hover:border-[#52c7c2] cursor-pointer'
                : 'border-[#f4ede0]/12 text-[#6e6559] cursor-not-allowed'
            }`}
          >
            Reload Last Checkpoint
          </button>
          <button
            type="button"
            onClick={onMap}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Zone Map &amp; Tracker (M)
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Settings &amp; Difficulty
          </button>
          <button
            type="button"
            onClick={onRelics}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Chronicle Relics
          </button>
          <button
            type="button"
            onClick={onPhoto}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Photo Mode
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#f4ede0]/20 text-[#d8ccb8] hover:border-[#d6b272] cursor-pointer"
          >
            Restart Expedition
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 text-xs tracking-[0.18em] uppercase text-[#a89c87] hover:text-[#f4ede0] cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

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

export function SettingsModal({
  save,
  onUpdate,
  onResetSaveData,
  onClose,
}: {
  save: SaveData;
  onUpdate: (partial: Partial<GameSettings>) => void;
  onResetSaveData: () => void;
  onClose: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const s = save.settings;
  const segBtn = (active: boolean) =>
    `px-3 py-1.5 text-xs tracking-wider uppercase cursor-pointer transition-colors whitespace-nowrap ${
      active
        ? 'bg-[#d6b272] text-[#0d1014] font-semibold'
        : 'bg-[#1a1f25] text-[#cbbda4] hover:text-[#f4ede0]'
    }`;

  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Settings and Difficulty">
      <div className={modalCard}>
        <div className="flex items-center justify-between border-b border-[#d6b272]/25 pb-3 mb-4">
          <h2
            className="text-xl tracking-[0.2em] text-[#f4ede0]"
            style={{ fontFamily: 'var(--font-display), serif' }}
          >
            SETTINGS
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="p-1.5 text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-[#f4ede0]">Combat Intensity</div>
              <div className="text-xs text-[#9c907d]">Adjusts enemy vitality, damage, and Focus gain.</div>
            </div>
            <div className="flex items-center gap-1">
              {(['explorer', 'raider', 'apex'] as CombatDifficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdate({ combatDifficulty: lvl })}
                  className={segBtn(s.combatDifficulty === lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-[#f4ede0]">Puzzle Complexity</div>
              <div className="text-xs text-[#9c907d]">Purist removes scanner glow and tightens prism angles.</div>
            </div>
            <div className="flex items-center gap-1">
              {(['guided', 'standard', 'purist'] as PuzzleDifficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdate({ puzzleDifficulty: lvl })}
                  className={segBtn(s.puzzleDifficulty === lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-[#f4ede0]">Graphics Quality</div>
              <div className="text-xs text-[#9c907d]">Auto detects hardware tier; adjust resolution scaling and shadows.</div>
            </div>
            <div className="flex items-center gap-1">
              {(['auto', 'low', 'medium', 'high'] as GraphicsQuality[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdate({ graphicsQuality: lvl })}
                  className={segBtn(s.graphicsQuality === lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#f4ede0]/10">
            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-[#cbbda4]">
                <span>Master Volume</span>
                <span className="font-mono tabular-nums">{Math.round(s.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.masterVolume}
                onChange={(e) => onUpdate({ masterVolume: Number(e.target.value) })}
                className="vespera-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-[#cbbda4]">
                <span>Music Volume</span>
                <span className="font-mono tabular-nums">{Math.round((s.musicVolume ?? 0.75) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.musicVolume ?? 0.75}
                onChange={(e) => onUpdate({ musicVolume: Number(e.target.value) })}
                className="vespera-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-[#cbbda4]">
                <span>SFX Volume</span>
                <span className="font-mono tabular-nums">{Math.round((s.sfxVolume ?? 0.85) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.sfxVolume ?? 0.85}
                onChange={(e) => onUpdate({ sfxVolume: Number(e.target.value) })}
                className="vespera-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-[#cbbda4]">
                <span>Ambience Volume</span>
                <span className="font-mono tabular-nums">{Math.round((s.ambienceVolume ?? 0.7) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.ambienceVolume ?? 0.7}
                onChange={(e) => onUpdate({ ambienceVolume: Number(e.target.value) })}
                className="vespera-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-xs text-[#cbbda4]">
                <span>Mouse Sensitivity</span>
                <span className="font-mono tabular-nums">{s.mouseSensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.05}
                value={s.mouseSensitivity}
                onChange={(e) => onUpdate({ mouseSensitivity: Number(e.target.value) })}
                className="vespera-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-xs text-[#cbbda4]">
                <span>Base Field of View</span>
                <span className="font-mono tabular-nums">{Math.round(s.baseFov)}°</span>
              </div>
              <input
                type="range"
                min={48}
                max={78}
                step={1}
                value={s.baseFov}
                onChange={(e) => onUpdate({ baseFov: Number(e.target.value) })}
                className="vespera-range w-full"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <label className="flex items-center gap-2.5 text-xs text-[#dfd5c5] cursor-pointer">
              <input
                type="checkbox"
                checked={s.showSpeedrunTimer}
                onChange={(e) => onUpdate({ showSpeedrunTimer: e.target.checked })}
                className="accent-[#d6b272]"
              />
              <span>Show Speedrun Split Timer</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[#dfd5c5] cursor-pointer">
              <input
                type="checkbox"
                checked={s.invertY}
                onChange={(e) => onUpdate({ invertY: e.target.checked })}
                className="accent-[#d6b272]"
              />
              <span>Invert Look Y-Axis</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[#dfd5c5] cursor-pointer">
              <input
                type="checkbox"
                checked={s.muted}
                onChange={(e) => onUpdate({ muted: e.target.checked })}
                className="accent-[#d6b272]"
              />
              <span>Mute Audio</span>
            </label>
          </div>

          <div className="pt-3 border-t border-[#f4ede0]/10 flex flex-col gap-3">
            <div className="text-xs tracking-[0.18em] uppercase text-[#d6b272]">
              Accessibility &amp; Input Modes
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { key: 'aimMode', label: 'Aim (RMB)' },
                  { key: 'crouchMode', label: 'Crouch (C)' },
                  { key: 'sprintMode', label: 'Sprint (Shift)' },
                ] as const
              ).map(({ key, label }) => (
                <div key={key} className="flex flex-col gap-1">
                  <span className="text-[11px] text-[#cbbda4]">{label}</span>
                  <div className="flex items-center gap-1">
                    {(['hold', 'toggle'] as InputTriggerMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdate({ [key]: mode })}
                        className={segBtn(s[key] === mode)}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2.5 text-xs text-[#dfd5c5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.reducedMotion}
                  onChange={(e) => onUpdate({ reducedMotion: e.target.checked })}
                  className="accent-[#d6b272]"
                />
                <span>Reduced Motion &amp; Shake</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#dfd5c5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.audioCaptions}
                  onChange={(e) => onUpdate({ audioCaptions: e.target.checked })}
                  className="accent-[#d6b272]"
                />
                <span>Audio Cue Captions</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#dfd5c5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.highContrastScanner}
                  onChange={(e) => onUpdate({ highContrastScanner: e.target.checked })}
                  className="accent-[#d6b272]"
                />
                <span>High-Contrast Scanner</span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-[#f4ede0]/10">
            <div className="text-xs tracking-[0.18em] uppercase text-[#d6b272] mb-2">
              New Game+ Modifiers {!save.hasCompletedOnce && '· Clear once to unlock'}
            </div>
            <div className="flex flex-wrap gap-5">
              <label className={`flex items-center gap-2 text-xs ${save.hasCompletedOnce ? 'text-[#dfd5c5] cursor-pointer' : 'text-[#6e6559] cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  disabled={!save.hasCompletedOnce}
                  checked={s.ngPlus.oneLife}
                  onChange={(e) => onUpdate({ ngPlus: { ...s.ngPlus, oneLife: e.target.checked } })}
                  className="accent-[#d6b272]"
                />
                <span>One-Life Expedition</span>
              </label>
              <label className={`flex items-center gap-2 text-xs ${save.hasCompletedOnce ? 'text-[#dfd5c5] cursor-pointer' : 'text-[#6e6559] cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  disabled={!save.hasCompletedOnce}
                  checked={s.ngPlus.darknessDescent}
                  onChange={(e) => onUpdate({ ngPlus: { ...s.ngPlus, darknessDescent: e.target.checked } })}
                  className="accent-[#d6b272]"
                />
                <span>Darkness Descent</span>
              </label>
              <label className={`flex items-center gap-2 text-xs ${save.hasCompletedOnce ? 'text-[#dfd5c5] cursor-pointer' : 'text-[#6e6559] cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  disabled={!save.hasCompletedOnce}
                  checked={s.ngPlus.glassCannon}
                  onChange={(e) => onUpdate({ ngPlus: { ...s.ngPlus, glassCannon: e.target.checked } })}
                  className="accent-[#d6b272]"
                />
                <span>Acrobatic Glass Cannon</span>
              </label>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-2 px-4 py-2 text-xs tracking-[0.14em] uppercase border border-[#cf523c]/45 text-[#e8a293] hover:border-[#cf523c] hover:text-[#f4ede0] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Save Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetSaveData();
                  setConfirmReset(false);
                }}
                className="px-4 py-2 text-xs font-semibold tracking-[0.14em] uppercase bg-[#b83f2e] text-[#f4ede0] hover:bg-[#cf4c38] cursor-pointer"
              >
                Confirm Erase
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs tracking-[0.14em] uppercase text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-xs font-semibold tracking-[0.2em] uppercase bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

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
              <div
                key={r.id}
                className="p-4 border border-[#d6b272]/20 bg-[#151a20]"
              >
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

export function PhotoModeOverlay({
  filter,
  onSetFilter,
  onCaptureScreenshot,
  onExit,
}: {
  filter: HudSnapshot['photoFilter'];
  onSetFilter: (f: HudSnapshot['photoFilter']) => void;
  onCaptureScreenshot: () => void;
  onExit: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-6 z-20 flex justify-center pointer-events-none px-4">
      <div className="flex flex-wrap items-center justify-center gap-2.5 px-4 py-2.5 bg-[#0d1014]/88 border border-[#d6b272]/40 pointer-events-auto">
        <span className="text-[11px] tracking-[0.18em] uppercase text-[#d6b272] mr-1">Photo Mode</span>
        {(['natural', 'golden', 'monochrome', 'indigo'] as HudSnapshot['photoFilter'][]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onSetFilter(f)}
            className={`px-2.5 py-1 text-[10px] tracking-wider uppercase cursor-pointer ${
              filter === f ? 'bg-[#d6b272] text-[#0d1014] font-semibold' : 'text-[#d8ccb8] hover:text-[#f4ede0]'
            }`}
          >
            {f}
          </button>
        ))}
        <button
          type="button"
          onClick={onCaptureScreenshot}
          className="ml-1 flex items-center gap-1.5 px-3 py-1 text-[10px] font-semibold tracking-wider uppercase bg-[#52c7c2] text-[#0d1014] hover:bg-[#6bd8d3] cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Capture</span>
        </button>
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1 text-[10px] tracking-wider uppercase border border-[#f4ede0]/30 text-[#f4ede0] cursor-pointer"
        >
          Exit (P)
        </button>
      </div>
    </div>
  );
}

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

export function ZoneMapModal({
  mapData,
  onClose,
}: {
  mapData: ZoneMapSnapshot;
  onClose: () => void;
}) {
  // World Z runs from +10 (start, south) to -162 (Astrolabe sanctum, north)
  const mapX = (x: number) => 120 + x * 4.2;
  const mapY = (z: number) => 420 + (z - 10) * 2.15;
  const headingDeg = (-mapData.playerYaw * 180) / Math.PI;

  const zoneCounts = (z: 'zone1' | 'zone2' | 'zone3') => {
    const r = mapData.relics.filter((item) => item.zone === z);
    const s = mapData.shards.filter((item) => item.zone === z);
    return {
      relicsFound: r.filter((item) => item.discovered).length,
      relicsTotal: r.length,
      shardsFound: s.filter((item) => item.collected).length,
      shardsTotal: s.length,
    };
  };

  const z1 = zoneCounts('zone1');
  const z2 = zoneCounts('zone2');
  const z3 = zoneCounts('zone3');

  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Zone Map and Relic Tracker">
      <div className={modalCard}>
        <div className="flex items-start justify-between border-b border-[#d6b272]/25 pb-4 mb-5">
          <div>
            <div className="flex items-center gap-2 text-[#d6b272] text-xs tracking-[0.2em] uppercase mb-1">
              <MapIcon className="w-4 h-4" />
              <span>Survey Chart</span>
            </div>
            <h2
              className="text-xl tracking-[0.2em] text-[#f4ede0]"
              style={{ fontFamily: 'var(--font-display), serif' }}
            >
              EXPEDITION MAP
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close map"
            onClick={onClose}
            className="p-2 text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 items-center">
          <div className="md:col-span-3 bg-[#0a0d11] border border-[#d6b272]/30 p-3 flex justify-center">
            <svg viewBox="0 0 240 450" className="w-full max-w-[240px] h-auto">
              {/* Zone III: Astrolabe Sanctum */}
              <circle cx="120" cy={mapY(-136)} r="82" fill="#1e1610" stroke="#d6b272" strokeOpacity="0.45" strokeWidth="1.2" />
              <text x="120" y={mapY(-178)} textAnchor="middle" fill="#a89c87" fontSize="9" letterSpacing="1.6">
                ZONE III · ASTROLABE
              </text>

              {/* Corridor 2→3 */}
              <rect x="106" y={mapY(-112)} width="28" height="36" fill="#161b21" stroke="#52c7c2" strokeOpacity="0.3" strokeWidth="1" />

              {/* Zone II: Flooded Cistern */}
              <rect x="36" y={mapY(-102)} width="168" height="106" rx="4" fill="#0f2128" stroke="#52c7c2" strokeOpacity="0.45" strokeWidth="1.2" />
              <text x="120" y={mapY(-54)} textAnchor="middle" fill="#76c5c2" fontSize="8.5" letterSpacing="1.5">
                ZONE II · CISTERN
              </text>

              {/* Corridor 1→2 */}
              <rect x="108" y={mapY(-50)} width="24" height="30" fill="#1c1914" stroke="#d6b272" strokeOpacity="0.35" strokeWidth="1" />

              {/* Zone I: Sun-Bleached Sluice */}
              <path
                d={`M64 ${mapY(12)} L176 ${mapY(12)} L186 ${mapY(-38)} L54 ${mapY(-38)} Z`}
                fill="#261e14"
                stroke="#e6b25c"
                strokeOpacity="0.5"
                strokeWidth="1.2"
              />
              <text x="120" y={mapY(-12)} textAnchor="middle" fill="#e6cf98" fontSize="8.5" letterSpacing="1.5">
                ZONE I · SLUICE
              </text>

              {/* Campfires */}
              {mapData.campfires.map((cf) => (
                <circle key={cf.id} cx={mapX(cf.x)} cy={mapY(cf.z)} r="4" fill="#e69f4c" stroke="#0a0d11" strokeWidth="1" />
              ))}

              {/* Shards */}
              {mapData.shards.map((sh) => (
                <rect
                  key={sh.id}
                  x={mapX(sh.x) - 2.5}
                  y={mapY(sh.z) - 2.5}
                  width="5"
                  height="5"
                  transform={`rotate(45 ${mapX(sh.x)} ${mapY(sh.z)})`}
                  fill={sh.collected ? '#365856' : '#52c7c2'}
                  stroke="#0a0d11"
                  strokeWidth="0.6"
                />
              ))}

              {/* Relics */}
              {mapData.relics.map((rel) => (
                <circle
                  key={rel.id}
                  cx={mapX(rel.x)}
                  cy={mapY(rel.z)}
                  r="3.2"
                  fill={rel.discovered ? '#5d4d32' : '#f4cf78'}
                  stroke="#0a0d11"
                  strokeWidth="0.7"
                />
              ))}

              {/* Player Heading Arrow */}
              <g transform={`translate(${mapX(mapData.playerX)}, ${mapY(mapData.playerZ)}) rotate(${headingDeg})`}>
                <polygon points="0,-7 4.5,5 0,2.5 -4.5,5" fill="#f4ede0" stroke="#0a0d11" strokeWidth="0.9" />
              </g>
            </svg>
          </div>

          <div className="md:col-span-2 flex flex-col gap-4 text-xs">
            <div className="flex flex-col gap-2.5 border-b border-[#f4ede0]/10 pb-4 font-mono tabular-nums">
              <div className="flex justify-between items-center">
                <span className="text-[#e6cf98]">Zone I · Sluice</span>
                <span className="text-[#cbbda4]">R {z1.relicsFound}/{z1.relicsTotal} · S {z1.shardsFound}/{z1.shardsTotal}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#76c5c2]">Zone II · Cistern</span>
                <span className="text-[#cbbda4]">R {z2.relicsFound}/{z2.relicsTotal} · S {z2.shardsFound}/{z2.shardsTotal}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#d6b272]">Zone III · Sanctum</span>
                <span className="text-[#cbbda4]">R {z3.relicsFound}/{z3.relicsTotal} · S {z3.shardsFound}/{z3.shardsTotal}</span>
              </div>
              <div className="flex justify-between items-center pt-1 text-[11px] text-[#9c907d]">
                <span>Pulley Shortcuts</span>
                <span>{mapData.shortcutsCut}/{mapData.shortcutsTotal} Cut</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 text-[11px] text-[#b8ab96]">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rotate-45 inline-block bg-[#52c7c2]" />
                <span>Orrery Shard (dimmed = collected)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#f4cf78]" />
                <span>Chronicle Relic (dimmed = recovered)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#e69f4c]" />
                <span>Field Campfire / Gear Bench</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-2 py-2.5 text-xs font-semibold tracking-[0.2em] uppercase bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589] cursor-pointer"
            >
              Close Chart (M)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

