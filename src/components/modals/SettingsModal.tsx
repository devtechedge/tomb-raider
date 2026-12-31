'use client';

import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  detectKeybindConflicts,
  formatKeyCode,
  KEYBIND_LABELS,
} from '../../game/core/rules';
import type {
  ColorblindMode,
  CombatDifficulty,
  GameSettings,
  GraphicsQuality,
  InputTriggerMode,
  KeybindAction,
  PuzzleDifficulty,
  SaveData,
} from '../../game/types';
import { modalBackdrop, modalCard } from './shared';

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
  const [rebinding, setRebinding] = useState<KeybindAction | null>(null);
  const s = save.settings;

  useEffect(() => {
    if (!rebinding) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebinding(null);
        return;
      }
      if (/^(Key[A-Z]|Digit[0-9]|Tab|Space)$/.test(e.code)) {
        onUpdate({
          keybinds: {
            ...DEFAULT_KEYBINDS,
            ...(s.keybinds ?? {}),
            [rebinding]: e.code,
          },
        });
        setRebinding(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebinding, s.keybinds, onUpdate]);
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

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div>
                <div className="text-xs font-medium text-[#dfd5c5]">Reticle &amp; Threat Palette</div>
                <div className="text-[11px] text-[#9c907d]">Colorblind-safe cues for bow draw, lock-on, and threat pips.</div>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap shrink-0 items-center gap-1">
                {(
                  [
                    { id: 'default', label: 'Default' },
                    { id: 'deuteranopia', label: 'Deutan' },
                    { id: 'protanopia', label: 'Protan' },
                    { id: 'tritanopia', label: 'Tritan' },
                  ] as { id: ColorblindMode; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate({ colorblindMode: opt.id })}
                    className={segBtn((s.colorblindMode ?? 'default') === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[#f4ede0]/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-[#d6b272] tracking-[0.16em] uppercase">Key Bindings</span>
                <button
                  type="button"
                  onClick={() => onUpdate({ keybinds: { ...DEFAULT_KEYBINDS } })}
                  className="text-[10px] tracking-[0.14em] uppercase text-[#cbbda4] hover:text-[#f4ede0] cursor-pointer"
                >
                  Reset Defaults
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {KEYBIND_LABELS.map(({ action, label }) => {
                  const active = rebinding === action;
                  const code = s.keybinds?.[action] ?? DEFAULT_KEYBINDS[action];
                  return (
                    <button
                      key={action}
                      type="button"
                      onClick={() => setRebinding(active ? null : action)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#d6b272] text-[#0d1014] border-[#d6b272] font-semibold'
                          : 'bg-[#1a1f25] text-[#dfd5c5] border-[#f4ede0]/15 hover:border-[#d6b272]/60'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      <span className="font-mono text-[10px] px-1 py-0.5 bg-black/25">
                        {active ? '…' : formatKeyCode(code)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const conflicts = detectKeybindConflicts({ ...DEFAULT_KEYBINDS, ...(s.keybinds ?? {}) });
                if (conflicts.length === 0) return null;
                return (
                  <div
                    role="alert"
                    className="mt-2 px-2.5 py-1.5 text-[11px] font-mono border border-[#cf523c]/60 bg-[#3a1612]/70 text-[#f2b3a6]"
                  >
                    Keybind conflict:{' '}
                    {conflicts
                      .map((c) => `${formatKeyCode(c.code)} (${c.actions.join(' / ')})`)
                      .join(', ')}
                  </div>
                );
              })()}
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
