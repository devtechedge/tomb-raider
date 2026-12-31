'use client';

import { useState } from 'react';
import { Camera, Grid } from 'lucide-react';
import type { HudSnapshot } from '../../game/types';

export function PhotoModeOverlay({
  filter,
  onSetFilter,
  onSetFov,
  onSetRoll,
  onSetAperture,
  onSetFocalDist,
  onSetTimeOfDay,
  onSetBokehEnabled,
  onCaptureScreenshot,
  onExit,
}: {
  filter: HudSnapshot['photoFilter'];
  onSetFilter: (f: HudSnapshot['photoFilter']) => void;
  onSetFov?: (fov: number) => void;
  onSetRoll?: (rollDeg: number) => void;
  onSetAperture?: (aperture: number) => void;
  onSetFocalDist?: (dist: number) => void;
  onSetTimeOfDay?: (angleRad: number | null) => void;
  onSetBokehEnabled?: (enabled: boolean) => void;
  onCaptureScreenshot: () => void;
  onExit: () => void;
}) {
  const [fov, setFov] = useState(54);
  const [roll, setRoll] = useState(0);
  const [aperture, setAperture] = useState(0);
  const [focalDist, setFocalDist] = useState(12);
  const [sunHour, setSunHour] = useState(0);
  const [bokehEnabled, setBokehEnabled] = useState(true);
  const [showGrid, setShowGrid] = useState(false);

  return (
    <>
      {showGrid && (
        <svg
          className="fixed inset-0 w-full h-full z-10 pointer-events-none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="33.33" y1="0" x2="33.33" y2="100" stroke="rgba(244,237,224,0.38)" strokeWidth="0.18" />
          <line x1="66.66" y1="0" x2="66.66" y2="100" stroke="rgba(244,237,224,0.38)" strokeWidth="0.18" />
          <line x1="0" y1="33.33" x2="100" y2="33.33" stroke="rgba(244,237,224,0.38)" strokeWidth="0.18" />
          <line x1="0" y1="66.66" x2="100" y2="66.66" stroke="rgba(244,237,224,0.38)" strokeWidth="0.18" />
        </svg>
      )}
      <div className="fixed inset-x-0 bottom-6 z-20 flex justify-center pointer-events-none px-4">
        <div className="flex flex-col gap-2.5 px-4 py-3 bg-[#0d1014]/90 border border-[#d6b272]/40 pointer-events-auto max-w-[96vw]">
          <div className="flex flex-wrap items-center justify-center gap-2">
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
              onClick={() => setShowGrid((g) => !g)}
              aria-pressed={showGrid}
              className={`flex items-center gap-1 px-2.5 py-1 text-[10px] tracking-wider uppercase border cursor-pointer ${
                showGrid
                  ? 'border-[#d6b272] text-[#d6b272] bg-[#d6b272]/15'
                  : 'border-[#f4ede0]/25 text-[#d8ccb8] hover:text-[#f4ede0]'
              }`}
            >
              <Grid className="w-3 h-3" />
              <span>Grid</span>
            </button>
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
          <div className="flex flex-wrap items-center justify-center gap-5 pt-1 border-t border-[#f4ede0]/10">
            <label className="flex items-center gap-2 text-[10px] font-mono text-[#cbbda4]">
              <span>FOV</span>
              <input
                type="range"
                min={28}
                max={90}
                step={1}
                value={fov}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFov(v);
                  onSetFov?.(v);
                }}
                className="vespera-range w-24"
              />
              <span className="w-8 tabular-nums">{fov}°</span>
            </label>
            <label className="flex items-center gap-2 text-[10px] font-mono text-[#cbbda4]">
              <span>TILT</span>
              <input
                type="range"
                min={-25}
                max={25}
                step={1}
                value={roll}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRoll(v);
                  onSetRoll?.(v);
                }}
                className="vespera-range w-24"
              />
              <span className="w-8 tabular-nums">{roll}°</span>
            </label>
            <label className="flex items-center gap-2 text-[10px] font-mono text-[#cbbda4]">
              <span>DOF</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={aperture}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setAperture(v);
                  onSetAperture?.(v / 100);
                }}
                className="vespera-range w-24"
              />
              <span className="w-9 tabular-nums">{aperture}%</span>
            </label>
            <label className="flex items-center gap-2 text-[10px] font-mono text-[#cbbda4]">
              <span>FOCUS</span>
              <input
                type="range"
                min={2}
                max={48}
                step={1}
                value={focalDist}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFocalDist(v);
                  onSetFocalDist?.(v);
                }}
                className="vespera-range w-20"
              />
              <span className="w-8 tabular-nums">{focalDist}m</span>
            </label>
            <label className="flex items-center gap-2 text-[10px] font-mono text-[#cbbda4]">
              <span>SUN</span>
              <input
                type="range"
                min={-60}
                max={60}
                step={2}
                value={sunHour}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSunHour(v);
                  onSetTimeOfDay?.(v === 0 ? null : (v * Math.PI) / 180);
                }}
                className="vespera-range w-20"
              />
              <span className="w-8 tabular-nums">{sunHour}°</span>
            </label>
            <button
              type="button"
              aria-pressed={bokehEnabled}
              onClick={() => {
                const next = !bokehEnabled;
                setBokehEnabled(next);
                onSetBokehEnabled?.(next);
              }}
              className={`px-2 py-0.5 text-[10px] font-mono uppercase border cursor-pointer ${
                bokehEnabled
                  ? 'border-[#52c7c2] text-[#52c7c2] bg-[#52c7c2]/15'
                  : 'border-[#f4ede0]/20 text-[#9c907d]'
              }`}
            >
              Bokeh {bokehEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
