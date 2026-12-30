'use client';

import { useRef, useState } from 'react';

export type TouchActionId =
  | 'jump'
  | 'dodge'
  | 'fire'
  | 'scan'
  | 'interact'
  | 'focus'
  | 'reload'
  | 'crouch'
  | 'heal';

interface HudTouchControlsProps {
  interactReady: boolean;
  onTouchMove: (dx: number, dz: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchAction: (action: TouchActionId) => void;
}

export function HudTouchControls({
  interactReady,
  onTouchMove,
  onTouchLook,
  onTouchAction,
}: HudTouchControlsProps) {
  const touchLastRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const stickRef = useRef<{ id: number; cx: number; cy: number; maxR: number } | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number; sprint: boolean }>({
    x: 0,
    y: 0,
    sprint: false,
  });

  return (
    <>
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

      {/* Touch-only Virtual Movement Thumbstick raised cleanly above H 3/4 vitals row */}
      <div
        aria-label="Movement thumbstick"
        className="fixed left-3 w-20 h-20 rounded-full sm:hidden pointer-events-auto touch-none flex items-center justify-center"
        style={{
          bottom: 'calc(11.25rem + env(safe-area-inset-bottom, 0px))',
          background: 'rgba(11, 14, 18, 0.42)',
          border: `1.5px solid ${stickOffset.sprint ? 'rgba(244, 198, 92, 0.85)' : 'rgba(214, 178, 114, 0.42)'}`,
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

      {/* Touch-only compact action controls with safe-area bottom inset */}
      <div
        className="fixed right-3 flex sm:hidden flex-col gap-1.5 pointer-events-auto"
        style={{ bottom: 'calc(8rem + env(safe-area-inset-bottom, 0px))' }}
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
            className={`relative px-3 py-2 text-xs font-mono border ${
              interactReady
                ? 'bg-[#d6b272]/25 border-[#52e0d4] text-[#f4ede0]'
                : 'bg-[#0b0e11]/85 border-[#d6b272]/60 text-[#f4ede0]'
            }`}
          >
            {interactReady && (
              <span
                aria-hidden="true"
                className="absolute -inset-1 border border-[#52e0d4]/80 pointer-events-none animate-pulse"
              />
            )}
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
    </>
  );
}
