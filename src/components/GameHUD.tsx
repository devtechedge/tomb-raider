'use client';

import { useRef } from 'react';
import { Pause, RotateCcw, Volume2, VolumeX, Camera } from 'lucide-react';
import { formatTime, WEAPON_DEFS } from '../game/core/rules';
import type { HudSnapshot, WeaponId } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  showTimer: boolean;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onPhotoMode: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchAction: (action: 'jump' | 'dodge' | 'fire' | 'scan' | 'interact' | 'focus' | 'reload') => void;
}

export default function GameHUD({
  hud,
  muted,
  showTimer,
  onPause,
  onRestart,
  onToggleMute,
  onPhotoMode,
  onSelectWeapon,
  onTouchLook,
  onTouchAction,
}: GameHUDProps) {
  const touchLastRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const staminaPct = Math.max(0, Math.min(100, hud.stamina));
  const scannerRingRadius = 10;
  const scannerRingCirc = 2 * Math.PI * scannerRingRadius;
  const scannerRingOffset = scannerRingCirc * (1 - Math.max(0, Math.min(1, hud.scannerCooldownPct)));
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const focusPct = Math.max(0, Math.min(100, (hud.focus / hud.maxFocus) * 100));
  const activeWeaponDef = WEAPON_DEFS[hud.activeWeapon];
  const activeWeaponState = hud.weapons[hud.activeWeapon];
  const lowHp = hpPct <= 30;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Low-HP & Focus desaturation peripheral edge vignettes (zero backdrop-filter!) */}
      {(lowHp || hud.damageFlash > 0.02) && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(138, 32, 24, 0.52) 100%)',
            opacity: Math.max(lowHp ? 0.55 : 0, hud.damageFlash),
          }}
        />
      )}
      {hud.focusActive && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(28, 86, 94, 0.42) 100%)',
          }}
        />
      )}

      {/* Center Reticle & Hit Markers */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        <div
          className="relative flex items-center justify-center transition-transform duration-100"
          style={{ transform: hud.aiming ? 'scale(0.82)' : 'scale(1)' }}
        >
          <span className="block w-1 h-1 bg-[#f4ede0]" style={{ boxShadow: '0 0 0 1px rgba(10,12,15,0.85)' }} />
          {hud.aiming && (
            <>
              <span className="absolute -top-3 w-px h-2 bg-[#d6b272]" />
              <span className="absolute -bottom-3 w-px h-2 bg-[#d6b272]" />
              <span className="absolute -left-3 h-px w-2 bg-[#d6b272]" />
              <span className="absolute -right-3 h-px w-2 bg-[#d6b272]" />
            </>
          )}
          {hud.hitMarker > 0 && (
            <svg viewBox="0 0 28 28" className="w-7 h-7 absolute">
              <path
                d="M5 5 L10 10 M23 5 L18 10 M5 23 L10 18 M23 23 L18 18"
                stroke={hud.critMarker > 0 ? '#f4c052' : '#f4ede0'}
                strokeWidth={hud.critMarker > 0 ? '2.2' : '1.6'}
              />
            </svg>
          )}
        </div>
      </div>

      {/* Diegetic Weakpoint Markers during Focus / Precision Aim */}
      {hud.weakpoints.map(
        (wp) =>
          wp.visible && (
            <div
              key={wp.id}
              className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${wp.x * 100}%`, top: `${wp.y * 100}%` }}
            >
              <svg viewBox="0 0 32 32" className="w-8 h-8">
                <polygon
                  points="16,3 29,16 16,29 3,16"
                  fill="none"
                  stroke={wp.critical ? '#f4a842' : '#52c7c2'}
                  strokeWidth="1.5"
                />
              </svg>
            </div>
          )
      )}

      {/* Cluster 1 (Top-Left): Zone heading + optional Split Timer + Objective progress */}
      <div className="fixed top-4 sm:top-5 left-3.5 sm:left-6 max-w-[175px] sm:max-w-none flex flex-col gap-0.5 sm:gap-1">
        <div
          className="text-[10px] sm:text-xs font-semibold tracking-[0.16em] sm:tracking-[0.22em] text-[#f4ede0] uppercase leading-tight truncate sm:overflow-visible"
          style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
        >
          {hud.zoneTitle}
        </div>
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-[#d6b272]"
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
        >
          {showTimer && <span>{formatTime(hud.elapsedSec)}</span>}
          {showTimer && <span aria-hidden="true">·</span>}
          <span>
            Relics {hud.relicsFound}/{hud.totalRelics}
          </span>
          {hud.zone === 'zone2' && !hud.zone2Solved && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Prisms {hud.mirrorsAligned}/{hud.mirrorsTotal}
              </span>
            </>
          )}
          {hud.zone === 'zone3' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Rings {hud.astrolabeProgress}/3
              </span>
            </>
          )}
        </div>
      </div>

      {/* Cluster 2 (Top-Right): Compact square utility icon buttons */}
      <div className="fixed top-4 sm:top-5 right-3 sm:right-6 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        <button
          type="button"
          aria-label="Photo Mode"
          onClick={(e) => {
            e.currentTarget.blur();
            onPhotoMode();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
        </button>
        <button
          type="button"
          aria-label="Restart expedition"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          aria-label="Pause game"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>

      {/* Boss Vitality Bar (Zone 3 Only) */}
      {hud.boss && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 w-[min(460px,82vw)] flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-xs tracking-[0.2em] uppercase text-[#f4ede0]">
            <span style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
              {hud.boss.name}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#e6b25c]">
              {hud.boss.staggered ? 'VENTS EXPOSED' : `PHASE ${hud.boss.phase}`}
            </span>
          </div>
          <div className="h-2 bg-[#0b0e11]/85 border border-[#d6b272]/45 overflow-hidden">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${(hud.boss.hp / hud.boss.maxHp) * 100}%`,
                backgroundColor: hud.boss.staggered ? '#52c7c2' : '#d68238',
              }}
            />
          </div>
        </div>
      )}

      {/* Subtle Diegetic Toast Notification */}
      {hud.toast && (
        <div className="fixed top-20 sm:top-24 inset-x-0 flex justify-center px-3 pointer-events-none">
          <div
            className="max-w-[92vw] px-3.5 sm:px-4 py-1.5 text-[11px] sm:text-xs tracking-[0.1em] sm:tracking-[0.14em] font-medium text-center leading-snug whitespace-normal sm:whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(11, 14, 18, 0.84)',
              borderBottom: `1px solid ${hud.toast.tone === 'gold' ? '#d6b272' : hud.toast.tone === 'warning' ? '#d66842' : 'rgba(244,237,224,0.35)'}`,
              color: hud.toast.tone === 'gold' ? '#f4d38c' : hud.toast.tone === 'warning' ? '#f4a288' : '#f4ede0',
            }}
          >
            {hud.toast.text}
          </div>
        </div>
      )}

      {/* World-space Contextual [E] Prompt */}
      {hud.prompt && hud.prompt.visible && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 flex items-center gap-2.5 px-3 py-1.5"
          style={{
            left: `${Math.max(12, Math.min(88, hud.prompt.screenX * 100))}%`,
            top: `${Math.max(18, Math.min(78, hud.prompt.screenY * 100))}%`,
            backgroundColor: 'rgba(11, 14, 18, 0.86)',
            border: '1px solid rgba(214, 178, 114, 0.65)',
          }}
        >
          <span className="w-5 h-5 flex items-center justify-center bg-[#d6b272] text-[#0b0e11] text-[11px] font-bold font-mono">
            {hud.prompt.key}
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-xs font-medium text-[#f4ede0] whitespace-nowrap">{hud.prompt.label}</span>
            {hud.prompt.sublabel && (
              <span className="text-[10px] tracking-[0.12em] uppercase text-[#d6b272]">{hud.prompt.sublabel}</span>
            )}
          </div>
        </div>
      )}

      {/* Subtle bottom scrim ensuring crisp HUD contrast over sunlit sandstone */}
      <div
        className="fixed inset-x-0 bottom-0 h-40 pointer-events-none"
        style={{
          background:
            'linear-gradient(0deg, rgba(9,11,14,0.72) 0%, rgba(9,11,14,0.28) 55%, rgba(9,11,14,0) 100%)',
        }}
      />

      {/* Cluster 3 (Bottom-Left): Vitality Bar with delayed ghost trail + Focus Gauge */}
      <div className="fixed bottom-14 sm:bottom-8 left-3 sm:left-14 w-[150px] sm:w-56 flex flex-col gap-1.5 sm:gap-2">
        <div className="flex items-end justify-between">
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <span className="text-[9px] sm:text-[10px] font-semibold tracking-[0.18em] uppercase text-[#e6d7be]">HP</span>
            <span className="text-xl sm:text-2xl font-semibold leading-none font-mono tabular-nums text-[#f4ede0]" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92)' }}>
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
          <div
            className="absolute inset-y-0 left-0 bg-[#d98552]/75"
            style={{ width: `${ghostPct}%` }}
          />
          <div
            className="absolute inset-y-0 left-0"
            style={{
              width: `${hpPct}%`,
              backgroundColor: lowHp ? '#cf4c3e' : '#f2eadc',
            }}
          />
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <span className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#76e0d4] w-12">Focus</span>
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
            className="text-[10px] font-semibold tracking-[0.16em] uppercase w-12"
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
      </div>

      {/* Cluster 4 (Bottom-Right): Active Weapon Micro-Counter, Reload Bar & Slot Keys */}
      <div className="fixed bottom-14 sm:bottom-8 right-3 sm:right-6 flex flex-col items-end gap-1 sm:gap-1.5">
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
        </div>
      </div>

      {/* Touch-only look drag pad on narrow viewports */}
      <div
        aria-hidden="true"
        className="fixed inset-y-20 right-0 w-1/2 sm:hidden pointer-events-auto touch-none"
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          if (t) touchLastRef.current = { x: t.clientX, y: t.clientY, id: t.identifier };
        }}
        onTouchMove={(e) => {
          const prev = touchLastRef.current;
          if (!prev) return;
          const t = Array.from(e.changedTouches).find((item) => item.identifier === prev.id);
          if (!t) return;
          const dx = t.clientX - prev.x;
          const dy = t.clientY - prev.y;
          touchLastRef.current = { x: t.clientX, y: t.clientY, id: t.identifier };
          onTouchLook(dx, dy);
        }}
        onTouchEnd={() => {
          touchLastRef.current = null;
        }}
        onTouchCancel={() => {
          touchLastRef.current = null;
        }}
      />

      {/* Touch-only compact fallback controls on narrow viewports */}
      <div className="fixed bottom-32 right-3 flex sm:hidden flex-col gap-1.5 pointer-events-auto">
        <div className="flex gap-1.5 justify-end">
          <button
            type="button"
            onClick={() => onTouchAction('scan')}
            className="px-2.5 py-1.5 text-[11px] font-mono bg-[#0b0e11]/85 border border-[#52c7c2]/50 text-[#76e0d4]"
          >
            SCAN
          </button>
          <button
            type="button"
            onClick={() => onTouchAction('reload')}
            className="px-2.5 py-1.5 text-[11px] font-mono bg-[#0b0e11]/85 border border-[#d6b272]/45 text-[#f4ede0]"
          >
            RLD
          </button>
        </div>
        <div className="flex gap-1.5 justify-end">
          <button
            type="button"
            onClick={() => onTouchAction('interact')}
            className="px-3 py-2 text-xs font-mono bg-[#0b0e11]/85 border border-[#d6b272]/60 text-[#f4ede0]"
          >
            E
          </button>
          <button
            type="button"
            onClick={() => onTouchAction('dodge')}
            className="px-2.5 py-2 text-xs font-mono bg-[#0b0e11]/85 border border-[#f4ede0]/35 text-[#f4ede0]"
          >
            DDG
          </button>
        </div>
        <div className="flex gap-1.5 justify-end">
          <button
            type="button"
            onClick={() => onTouchAction('jump')}
            className="px-3 py-2 text-xs font-mono bg-[#0b0e11]/85 border border-[#f4ede0]/40 text-[#f4ede0]"
          >
            JMP
          </button>
          <button
            type="button"
            onClick={() => onTouchAction('fire')}
            className="px-3 py-2 text-xs font-mono bg-[#d6b272] text-[#0b0e11] font-semibold"
          >
            FIRE
          </button>
        </div>
      </div>
    </div>
  );
}
