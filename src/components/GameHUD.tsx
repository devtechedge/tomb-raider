'use client';

import { useEffect, useRef, useState } from 'react';
import type { ProjectionFrame } from '../game/core/GameEngine';
import type { HudSnapshot, WeaponId } from '../game/types';
import { HudBossBar } from './hud/HudBossBar';
import { COMPASS_POINTS, HudCompass, wrapDegDelta } from './hud/HudCompass';
import { HudReticle } from './hud/HudReticle';
import { HudTopBar } from './hud/HudTopBar';
import { HudTouchControls, type TouchActionId } from './hud/HudTouchControls';
import { HudVitalsCluster } from './hud/HudVitalsCluster';
import { HudWeaponCluster } from './hud/HudWeaponCluster';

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
  onCycleArrowType?: () => void;
  onTouchMove: (dx: number, dz: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchAction: (action: TouchActionId) => void;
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
  onCycleArrowType,
  onTouchMove,
  onTouchLook,
  onTouchAction,
}: GameHUDProps) {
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

  const promptElRef = useRef<HTMLDivElement | null>(null);
  const wpElMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const compassCardRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const compassObjRef = useRef<HTMLSpanElement | null>(null);
  const compassCfRef = useRef<HTMLSpanElement | null>(null);
  const compassWpRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    registerProjection((frame: ProjectionFrame) => {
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

      if (compassWpRef.current) {
        if (frame.waypointBearing !== null) {
          const wpDeg = (frame.waypointBearing * 180) / Math.PI;
          const delta = wrapDegDelta(wpDeg - headingDeg);
          const clamped = Math.max(-fovSpanDeg * 0.48, Math.min(fovSpanDeg * 0.48, delta));
          compassWpRef.current.style.left = `${50 + (clamped / fovSpanDeg) * 100}%`;
          compassWpRef.current.style.opacity = Math.abs(delta) > fovSpanDeg * 0.5 ? '0.65' : '1';
        } else {
          compassWpRef.current.style.opacity = '0';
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

  const lowHp = (hud.hp / hud.maxHp) * 100 <= 30;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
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

      <HudReticle hud={hud} />

      {/* Diegetic Weakpoint Markers */}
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

      <HudCompass
        cardRefs={compassCardRefs}
        objRef={compassObjRef}
        cfRef={compassCfRef}
        waypointRef={compassWpRef}
      />

      <HudTopBar
        hud={hud}
        muted={muted}
        showTimer={showTimer}
        onPause={onPause}
        onRestart={onRestart}
        onToggleMute={onToggleMute}
        onPhotoMode={onPhotoMode}
        onOpenMap={onOpenMap}
      />

      {hud.boss && <HudBossBar boss={hud.boss} />}

      {hud.zoneBanner && (
        <div
          key={hud.zoneBanner.id}
          className={`fixed inset-x-0 flex flex-col items-center pointer-events-none px-4 ${
            hud.boss ? 'top-[30%] sm:top-[23%]' : 'top-[20%]'
          }`}
        >
          <div className="text-[10px] sm:text-xs font-mono tracking-[0.18em] sm:tracking-[0.28em] uppercase text-[#d6b272]" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>
            {hud.zoneBanner.subtitle}
          </div>
          <div className="mt-1 text-base sm:text-2xl tracking-[0.12em] sm:tracking-[0.24em] uppercase text-[#f4ede0] text-center" style={{ fontFamily: 'var(--font-display), serif', textShadow: '0 2px 10px rgba(0,0,0,0.95)' }}>
            {hud.zoneBanner.title}
          </div>
          <div className="mt-2 h-px w-36 bg-gradient-to-r from-transparent via-[#d6b272]/80 to-transparent" />
        </div>
      )}

      {hud.toast && (
        <div
          className={`fixed inset-x-0 flex justify-center px-3 pointer-events-none ${
            hud.boss ? 'top-40 sm:top-28' : 'top-24'
          }`}
        >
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

      {hud.contextPrompt && (
        <div className="fixed bottom-24 sm:bottom-16 inset-x-0 flex justify-center px-3 pointer-events-none">
          <div className="flex items-center gap-2 px-3 py-1 text-[10px] sm:text-[11px] tracking-[0.14em] uppercase text-[#e6d7be]" style={{ backgroundColor: 'rgba(11, 14, 18, 0.78)', borderLeft: '2px solid #d6b272' }}>
            {hud.contextPrompt.key && <span className="px-1.5 py-0.5 bg-[#d6b272] text-[#0b0e11] font-mono font-bold text-[10px]">{hud.contextPrompt.key}</span>}
            <span>{hud.contextPrompt.text}</span>
          </div>
        </div>
      )}

      {hud.audioCaption && (
        <div
          key={hud.audioCaption.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-12 sm:bottom-8 left-1/2 -translate-x-1/2 px-3 py-1 text-[11px] font-mono tracking-wide pointer-events-none max-w-[82vw] text-center"
          style={{
            backgroundColor: 'rgba(9, 12, 15, 0.86)',
            borderBottom: `1px solid ${hud.audioCaption.tone === 'alert' ? '#e86a4c' : hud.audioCaption.tone === 'puzzle' ? '#52c7c2' : '#d6b272'}`,
            color: hud.audioCaption.tone === 'alert' ? '#f6b19f' : hud.audioCaption.tone === 'puzzle' ? '#9debe6' : '#f4ede0',
          }}
        >
          [{hud.audioCaption.text}]
        </div>
      )}

      {showSavePulse && (
        <div aria-live="polite" className="fixed top-14 sm:top-16 right-3 sm:right-6 flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono tracking-[0.16em] uppercase text-[#d6b272] pointer-events-none" style={{ backgroundColor: 'rgba(11, 14, 18, 0.82)', border: '1px solid rgba(214, 178, 114, 0.35)' }}>
          <span className="w-1.5 h-1.5 bg-[#52c7c2]" />
          <span>{hud.checkpointActive ? 'Checkpoint Saved' : 'Saved'}</span>
        </div>
      )}

      {hud.cinematicActive && (
        <div className="fixed bottom-20 sm:bottom-24 right-4 sm:right-6 px-2.5 py-1 text-[10px] font-mono tracking-[0.16em] uppercase text-[#f4ede0] pointer-events-none" style={{ backgroundColor: 'rgba(11, 14, 18, 0.82)', border: '1px solid rgba(214, 178, 114, 0.5)' }}>
          [Esc / Space] Skip
        </div>
      )}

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
            {hud.prompt.sublabel && <span className="text-[10px] tracking-[0.12em] uppercase text-[#d6b272]">{hud.prompt.sublabel}</span>}
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 h-40 pointer-events-none" style={{ background: 'linear-gradient(0deg, rgba(9,11,14,0.72) 0%, rgba(9,11,14,0.28) 55%, rgba(9,11,14,0) 100%)' }} />

      <HudVitalsCluster hud={hud} />
      <HudWeaponCluster hud={hud} onSelectWeapon={onSelectWeapon} onCycleArrowType={onCycleArrowType} />

      <HudTouchControls
        interactReady={Boolean(hud.prompt && hud.prompt.visible)}
        onTouchMove={onTouchMove}
        onTouchLook={onTouchLook}
        onTouchAction={onTouchAction}
      />
    </div>
  );
}
