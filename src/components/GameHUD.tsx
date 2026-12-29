'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, RotateCcw, Volume2, VolumeX, Camera, Map as MapIcon } from 'lucide-react';
import type { ProjectionFrame } from '../game/core/GameEngine';
import { formatSplitDelta, formatTime, WEAPON_DEFS } from '../game/core/rules';
import type { HudSnapshot, WeaponId } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  showTimer: boolean;
  registerProjection: (cb: ((frame: ProjectionFrame) => void) | null) => void;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onPhotoMode: () => void;
  onOpenMap: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onTouchMove: (dx: number, dz: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchAction: (
    action: 'jump' | 'dodge' | 'fire' | 'scan' | 'interact' | 'focus' | 'reload' | 'crouch' | 'heal'
  ) => void;
}

const COMPASS_POINTS: { deg: number; label: string; major: boolean }[] = [
  { deg: 0, label: 'N', major: true },
  { deg: 45, label: 'NE', major: false },
  { deg: 90, label: 'E', major: true },
  { deg: 135, label: 'SE', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 225, label: 'SW', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 315, label: 'NW', major: false },
];

function wrapDegDelta(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

export default function GameHUD({
  hud,
  muted,
  showTimer,
  registerProjection,
  onPause,
  onRestart,
  onToggleMute,
  onPhotoMode,
  onOpenMap,
  onSelectWeapon,
  onTouchMove,
  onTouchLook,
  onTouchAction,
}: GameHUDProps) {
  const touchLastRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const stickRef = useRef<{ id: number; cx: number; cy: number; maxR: number } | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number; sprint: boolean }>({
    x: 0,
    y: 0,
    sprint: false,
  });
  const [showSavePulse, setShowSavePulse] = useState(false);
  const lastSavePulseRef = useRef<number>(hud.savePulseId ?? 0);

  useEffect(() => {
    const pulse = hud.savePulseId ?? 0;
    if (pulse <= lastSavePulseRef.current) return;
    lastSavePulseRef.current = pulse;
    setShowSavePulse(true);
    const id = window.setTimeout(() => setShowSavePulse(false), 1800);
    return () => window.clearTimeout(id);
  }, [hud.savePulseId]);

  // Imperative 60 FPS DOM refs driven directly by requestAnimationFrame projection callback
  const promptElRef = useRef<HTMLDivElement | null>(null);
  const wpElMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const compassCardRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const compassObjRef = useRef<HTMLSpanElement | null>(null);
  const compassCfRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    registerProjection((frame: ProjectionFrame) => {
      // cameraYaw = 0 faces -Z (North = 0°). Rotating left (+yaw) turns toward West (270° / -90°).
      const headingDeg = (-frame.cameraYaw * 180) / Math.PI;
      const fovSpanDeg = 120;

      for (let i = 0; i < COMPASS_POINTS.length; i++) {
        const el = compassCardRefs.current[i];
        if (!el) continue;
        const delta = wrapDegDelta(COMPASS_POINTS[i].deg - headingDeg);
        if (Math.abs(delta) > fovSpanDeg * 0.56) {
          el.style.opacity = '0';
        } else {
          const pct = 50 + (delta / fovSpanDeg) * 100;
          el.style.left = `${pct}%`;
          el.style.opacity = `${Math.max(0, 1 - Math.abs(delta) / (fovSpanDeg * 0.54))}`;
        }
      }

      if (compassObjRef.current && frame.objectiveBearing !== null) {
        const objDeg = (frame.objectiveBearing * 180) / Math.PI;
        const delta = wrapDegDelta(objDeg - headingDeg);
        const clamped = Math.max(-fovSpanDeg * 0.48, Math.min(fovSpanDeg * 0.48, delta));
        compassObjRef.current.style.left = `${50 + (clamped / fovSpanDeg) * 100}%`;
        compassObjRef.current.style.opacity = Math.abs(delta) > fovSpanDeg * 0.5 ? '0.6' : '1';
      }

      if (compassCfRef.current && frame.campfireBearing !== null) {
        const cfDeg = (frame.campfireBearing * 180) / Math.PI;
        const delta = wrapDegDelta(cfDeg - headingDeg);
        if (Math.abs(delta) > fovSpanDeg * 0.52) {
          compassCfRef.current.style.opacity = '0';
        } else {
          compassCfRef.current.style.left = `${50 + (delta / fovSpanDeg) * 100}%`;
          compassCfRef.current.style.opacity = '0.9';
        }
      }

      if (promptElRef.current && frame.prompt) {
        if (frame.prompt.visible) {
          const px = Math.max(12, Math.min(88, frame.prompt.sx * 100));
          const py = Math.max(18, Math.min(78, frame.prompt.sy * 100));
          promptElRef.current.style.left = `${px}%`;
          promptElRef.current.style.top = `${py}%`;
          promptElRef.current.style.opacity = '1';
        } else {
          promptElRef.current.style.opacity = '0';
        }
      }

      for (let i = 0; i < frame.weakpointCount; i++) {
        const wp = frame.weakpoints[i];
        const el = wpElMapRef.current.get(wp.id);
        if (!el) continue;
        el.style.left = `${wp.x * 100}%`;
        el.style.top = `${wp.y * 100}%`;
        el.style.opacity = wp.visible ? '1' : '0';
      }
    });

    return () => {
      registerProjection(null);
    };
  }, [registerProjection]);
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
            <svg viewBox="0 0 32 32" className="w-8 h-8 absolute">
              <path
                d={
                  hud.critMarker > 0
                    ? 'M4 4 L11 11 M28 4 L21 11 M4 28 L11 21 M28 28 L21 21 M16 2 L16 6 M16 26 L16 30 M2 16 L6 16 M26 16 L30 16'
                    : 'M6 6 L11 11 M26 6 L21 11 M6 26 L11 21 M26 26 L21 21'
                }
                stroke={hud.critMarker > 0 ? '#f4c052' : '#f4ede0'}
                strokeWidth={hud.critMarker > 0 ? '2.2' : '1.5'}
              />
            </svg>
          )}
        </div>

        {/* Directional Damage Arc */}
        {hud.damageArc && hud.damageArc.intensity > 0.04 && (
          <svg
            key={hud.damageArc.id}
            viewBox="0 0 120 120"
            className="w-32 h-32 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              transform: `translate(-50%, -50%) rotate(${(hud.damageArc.angleRad * 180) / Math.PI}deg)`,
              opacity: hud.damageArc.intensity,
            }}
          >
            <path
              d="M 38 14 A 52 52 0 0 1 82 14"
              fill="none"
              stroke="#e85842"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Off-Screen Threat Pips */}
        {hud.threatPips &&
          hud.threatPips.map((pip) => {
            const deg = (pip.angleRad * 180) / Math.PI;
            return (
              <div
                key={pip.id}
                className="absolute left-1/2 top-1/2 pointer-events-none"
                style={{
                  transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-64px)`,
                }}
              >
                <span
                  className="block w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[7px]"
                  style={{
                    borderBottomColor:
                      pip.kind === 'boss' ? '#f4a842' : pip.kind === 'sniper' ? '#52c7c2' : '#e85842',
                  }}
                />
              </div>
            );
          })}

        {/* Underwater Breath Arc (Zone 2 Cistern) */}
        {(hud.breathPct ?? 100) < 99 && (
          <div className="absolute left-1/2 top-10 -translate-x-1/2 flex flex-col items-center gap-0.5 pointer-events-none">
            <div className="w-20 h-1.5 bg-[#0a0d11]/90 border border-[#52c7c2]/60 overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${Math.max(0, Math.min(100, hud.breathPct ?? 100))}%`,
                  backgroundColor: (hud.breathPct ?? 100) < 35 ? '#e85842' : '#52c7c2',
                }}
              />
            </div>
            <span className="text-[9px] font-mono tracking-[0.16em] uppercase text-[#9debe6]">
              O2 {hud.breathPct ?? 100}%
            </span>
          </div>
        )}
      </div>

      {/* Diegetic Weakpoint Markers during Focus / Precision Aim (RAF DOM-ref positioned) */}
      {hud.weakpoints.map(
        (wp) =>
          wp.visible && (
            <div
              key={wp.id}
              ref={(el) => {
                if (el) wpElMapRef.current.set(wp.id, el);
                else wpElMapRef.current.delete(wp.id);
              }}
              className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none will-change-transform"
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

      {/* Top-Center Diegetic Archaeological Compass Ribbon (60 FPS RAF-driven) */}
      <div
        aria-hidden="true"
        className="fixed top-14 sm:top-4 left-1/2 -translate-x-1/2 w-[220px] sm:w-[300px] h-6 pointer-events-none overflow-hidden"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,14,18,0) 0%, rgba(11,14,18,0.66) 18%, rgba(11,14,18,0.66) 82%, rgba(11,14,18,0) 100%)',
        }}
      >
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#d6b272]/40 to-transparent" />
        <div className="absolute left-1/2 -translate-x-1/2 bottom-0 w-px h-2 bg-[#f4ede0]/75" />
        {COMPASS_POINTS.map((pt, idx) => (
          <span
            key={pt.label}
            ref={(el) => {
              compassCardRefs.current[idx] = el;
            }}
            className={`absolute top-0.5 -translate-x-1/2 font-mono tracking-wider leading-none ${
              pt.major ? 'text-[11px] font-semibold text-[#f4ede0]' : 'text-[9px] text-[#d6b272]/80'
            }`}
            style={{
              left: '50%',
              opacity: 0,
              textShadow: '0 1px 3px rgba(0,0,0,0.9)',
            }}
          >
            {pt.label}
          </span>
        ))}
        {/* Objective beacon diamond */}
        <span
          ref={compassObjRef}
          className="absolute bottom-0.5 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#e6b25c] border border-[#0b0e11]"
          style={{ left: '50%', opacity: 0.9 }}
        />
        {/* Nearest campfire dot */}
        <span
          ref={compassCfRef}
          className="absolute bottom-1 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#52c7c2]"
          style={{ left: '50%', opacity: 0 }}
        />
      </div>

      {/* Cluster 1 (Top-Left): Zone heading + optional Split Timer + Objective progress */}
      <div className="fixed top-4 sm:top-5 left-3.5 sm:left-6 max-w-[165px] sm:max-w-none flex flex-col gap-0.5 sm:gap-1">
        <div
          className="text-[9.5px] sm:text-xs font-semibold tracking-[0.11em] sm:tracking-[0.22em] text-[#f4ede0] uppercase leading-tight truncate sm:overflow-visible"
          style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
        >
          {hud.zoneTitle}
        </div>
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-[#d6b272]"
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
        >
          {showTimer && <span>{formatTime(hud.elapsedSec)}</span>}
          {showTimer && hud.splitDeltaSec !== null && hud.splitDeltaSec !== undefined && (
            <span
              className="text-[9.5px] sm:text-[10px]"
              style={{ color: hud.splitDeltaSec <= 0 ? '#52c7c2' : '#e6a25c' }}
            >
              {formatSplitDelta(hud.splitDeltaSec)}
            </span>
          )}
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
          aria-label="Zone Map (M)"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenMap();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0d1014]/75 border border-[#d6b272]/30 text-[#f4ede0] hover:border-[#d6b272] transition-colors cursor-pointer"
        >
          <MapIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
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
        <div className="fixed top-22 sm:top-13 left-1/2 -translate-x-1/2 w-[min(460px,82vw)] flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-xs tracking-[0.2em] uppercase text-[#f4ede0]">
            <span style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
              {hud.boss.name}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#e6b25c]">
              {hud.boss.finisherReady
                ? 'FINISHER [E]'
                : hud.boss.staggered
                ? 'VENTS EXPOSED'
                : `PHASE ${hud.boss.phase}`}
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

      {/* Zone Transition Title Banner */}
      {hud.zoneBanner && (
        <div
          key={hud.zoneBanner.id}
          className="fixed top-[20%] inset-x-0 flex flex-col items-center pointer-events-none px-4"
        >
          <div
            className="text-[10px] sm:text-xs font-mono tracking-[0.18em] sm:tracking-[0.28em] uppercase text-[#d6b272]"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}
          >
            {hud.zoneBanner.subtitle}
          </div>
          <div
            className="mt-1 text-base sm:text-2xl tracking-[0.12em] sm:tracking-[0.24em] uppercase text-[#f4ede0] text-center"
            style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 2px 10px rgba(0,0,0,0.95)' }}
          >
            {hud.zoneBanner.title}
          </div>
          <div className="mt-2 h-px w-36 bg-gradient-to-r from-transparent via-[#d6b272]/80 to-transparent" />
        </div>
      )}

      {/* Subtle Diegetic Toast Notification */}
      {hud.toast && (
        <div className="fixed top-24 inset-x-0 flex justify-center px-3 pointer-events-none">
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

      {/* Contextual Hint Strip (e.g. Mantle / Grapple release) */}
      {hud.contextPrompt && (
        <div className="fixed bottom-24 sm:bottom-16 inset-x-0 flex justify-center px-3 pointer-events-none">
          <div
            className="flex items-center gap-2 px-3 py-1 text-[10px] sm:text-[11px] tracking-[0.14em] uppercase text-[#e6d7be]"
            style={{
              backgroundColor: 'rgba(11, 14, 18, 0.78)',
              borderLeft: '2px solid #d6b272',
            }}
          >
            {hud.contextPrompt.key && (
              <span className="px-1.5 py-0.5 bg-[#d6b272] text-[#0b0e11] font-mono font-bold text-[10px]">
                {hud.contextPrompt.key}
              </span>
            )}
            <span>{hud.contextPrompt.text}</span>
          </div>
        </div>
      )}

      {/* Accessibility Audio Cue Captions */}
      {hud.audioCaption && (
        <div
          key={hud.audioCaption.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-12 sm:bottom-8 left-1/2 -translate-x-1/2 px-3 py-1 text-[11px] font-mono tracking-wide pointer-events-none max-w-[82vw] text-center"
          style={{
            backgroundColor: 'rgba(9, 12, 15, 0.86)',
            borderBottom: `1px solid ${
              hud.audioCaption.tone === 'alert'
                ? '#e86a4c'
                : hud.audioCaption.tone === 'puzzle'
                ? '#52c7c2'
                : '#d6b272'
            }`,
            color:
              hud.audioCaption.tone === 'alert'
                ? '#f6b19f'
                : hud.audioCaption.tone === 'puzzle'
                ? '#9debe6'
                : '#f4ede0',
          }}
        >
          [{hud.audioCaption.text}]
        </div>
      )}

      {/* Transient Save / Checkpoint Confirmation */}
      {showSavePulse && (
        <div
          aria-live="polite"
          className="fixed top-14 sm:top-16 right-3 sm:right-6 flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono tracking-[0.16em] uppercase text-[#d6b272] pointer-events-none"
          style={{
            backgroundColor: 'rgba(11, 14, 18, 0.82)',
            border: '1px solid rgba(214, 178, 114, 0.35)',
          }}
        >
          <span className="w-1.5 h-1.5 bg-[#52c7c2]" />
          <span>{hud.checkpointActive ? 'Checkpoint Saved' : 'Saved'}</span>
        </div>
      )}

      {/* World-space Contextual [E] Prompt (60 FPS RAF DOM-ref positioned) */}
      {hud.prompt && hud.prompt.visible && (
        <div
          ref={promptElRef}
          className="fixed -translate-x-1/2 -translate-y-1/2 flex items-center gap-2.5 px-3 py-1.5 will-change-transform"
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
      <div
        className="fixed bottom-4 sm:bottom-8 left-3 sm:left-16 w-[152px] sm:w-56 flex flex-col gap-1.5 sm:gap-2"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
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

        <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono tracking-wider">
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

      {/* Cluster 4 (Bottom-Right): Active Weapon Micro-Counter, Reload Bar & Slot Keys */}
      <div className="fixed bottom-4 sm:bottom-8 right-3 sm:right-6 flex flex-col items-end gap-1 sm:gap-1.5">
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

      {/* Touch-only Virtual Movement Thumbstick on narrow viewports (raised cleanly above vitals bar) */}
      <div
        aria-label="Movement thumbstick"
        className="fixed bottom-44 left-3 w-20 h-20 rounded-full sm:hidden pointer-events-auto touch-none flex items-center justify-center"
        style={{
          background: 'rgba(11, 14, 18, 0.42)',
          border: `1.5px solid ${stickOffset.sprint ? 'rgba(244, 198, 92, 0.85)' : 'rgba(214, 178, 114, 0.42)'}`,
          marginBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          if (!t) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          stickRef.current = { id: t.identifier, cx, cy, maxR: rect.width * 0.42 };
        }}
        onTouchMove={(e) => {
          const s = stickRef.current;
          if (!s) return;
          const t = Array.from(e.changedTouches).find((item) => item.identifier === s.id);
          if (!t) return;
          let ox = t.clientX - s.cx;
          let oy = t.clientY - s.cy;
          const dist = Math.hypot(ox, oy);
          if (dist > s.maxR) {
            ox = (ox / dist) * s.maxR;
            oy = (oy / dist) * s.maxR;
          }
          const nx = ox / s.maxR;
          const nz = -oy / s.maxR;
          const sprint = nz > 0.82 && Math.hypot(nx, nz) > 0.85;
          setStickOffset({ x: ox, y: oy, sprint });
          onTouchMove(nx, nz);
        }}
        onTouchEnd={(e) => {
          const id = stickRef.current?.id;
          if (id === undefined || !Array.from(e.changedTouches).some((t) => t.identifier === id)) {
            return;
          }
          stickRef.current = null;
          setStickOffset({ x: 0, y: 0, sprint: false });
          onTouchMove(0, 0);
        }}
        onTouchCancel={(e) => {
          const id = stickRef.current?.id;
          if (id === undefined || !Array.from(e.changedTouches).some((t) => t.identifier === id)) {
            return;
          }
          stickRef.current = null;
          setStickOffset({ x: 0, y: 0, sprint: false });
          onTouchMove(0, 0);
        }}
      >
        <div
          className="w-9 h-9 rounded-full border border-[#d6b272]/80 bg-[#d6b272]/35 pointer-events-none"
          style={{
            transform: `translate3d(${stickOffset.x}px, ${stickOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Touch-only compact fallback controls on narrow viewports */}
      <div
        className="fixed bottom-32 right-3 flex sm:hidden flex-col gap-1.5 pointer-events-auto"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex gap-1.5 justify-end">
          <button
            type="button"
            onClick={() => onTouchAction('heal')}
            className="px-2 py-1.5 text-[10px] font-mono bg-[#0b0e11]/85 border border-[#76e0d4]/45 text-[#9debe6]"
          >
            H
          </button>
          <button
            type="button"
            onClick={() => onTouchAction('crouch')}
            className="px-2 py-1.5 text-[10px] font-mono bg-[#0b0e11]/85 border border-[#f4ede0]/35 text-[#e6d7be]"
          >
            C
          </button>
          <button
            type="button"
            onClick={() => onTouchAction('scan')}
            className="px-2.5 py-1.5 text-[10px] font-mono bg-[#0b0e11]/85 border border-[#52c7c2]/50 text-[#76e0d4]"
          >
            SCAN
          </button>
          <button
            type="button"
            onClick={() => onTouchAction('reload')}
            className="px-2 py-1.5 text-[10px] font-mono bg-[#0b0e11]/85 border border-[#d6b272]/45 text-[#f4ede0]"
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
