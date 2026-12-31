'use client';

import { useState, type MouseEvent } from 'react';
import { Compass, Flame, Map as MapIcon, MapPin, X } from 'lucide-react';
import {
  computeHeadingDeg,
  getCellRectInMap,
  MAP_GRID_COLS,
  MAP_VIEWBOX_H,
  MAP_VIEWBOX_W,
  projectWorldToMap,
  unprojectMapToWorld,
  type ZoneMapSnapshot,
} from '../../game/core/ZoneMapProjection';
import { modalBackdrop, modalCard } from './shared';

export function ZoneMapModal({
  mapData,
  waypoint = null,
  onSetWaypoint,
  onFastTravel,
  onClose,
}: {
  mapData: ZoneMapSnapshot;
  waypoint?: { x: number; z: number } | null;
  onSetWaypoint?: (wp: { x: number; z: number } | null) => void;
  onFastTravel?: (campfireId: string) => void;
  onClose: () => void;
}) {
  const [layerFilter, setLayerFilter] = useState<'all' | 'relics' | 'camps'>('all');
  const mapPt = (x: number, z: number) => projectWorldToMap(x, z);
  const mapY = (z: number) => projectWorldToMap(0, z).y;
  const headingDeg = computeHeadingDeg(mapData.playerYaw);
  const playerPt = mapPt(mapData.playerX, mapData.playerZ);
  const wpPt = waypoint ? mapPt(waypoint.x, waypoint.z) : null;

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onSetWaypoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * MAP_VIEWBOX_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * MAP_VIEWBOX_H;
    const world = unprojectMapToWorld(svgX, svgY);
    if (waypoint && Math.hypot(world.x - waypoint.x, world.z - waypoint.z) < 3.2) {
      onSetWaypoint(null);
      return;
    }
    onSetWaypoint(world);
  };

  const showRelics = layerFilter === 'all' || layerFilter === 'relics';
  const showCamps = layerFilter === 'all' || layerFilter === 'camps';
  const showMechanisms = layerFilter === 'all';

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
  const waterBadgeColor =
    mapData.waterState === 'drained'
      ? 'text-[#d6b272] border-[#d6b272]/45'
      : mapData.waterState === 'draining'
      ? 'text-[#8adbd7] border-[#52c7c2]/55'
      : 'text-[#6db5d9] border-[#5292c8]/50';

  const canFastTravel = Boolean(onFastTravel) && !mapData.inCombat;

  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Zone Map and Relic Tracker">
      <div className={modalCard}>
        <div className="flex items-start justify-between border-b border-[#d6b272]/25 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2 text-[#d6b272] text-xs tracking-[0.2em] uppercase mb-1">
              <MapIcon className="w-4 h-4" />
              <span>Survey Chart · {mapData.exploredPct}% Mapped</span>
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

        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 items-start">
          <div className="md:col-span-3 bg-[#0a0d11] border border-[#d6b272]/30 p-3 flex flex-col items-center relative gap-2">
            <div className="flex w-full items-center justify-between gap-2 text-[10px] font-mono">
              <div className="flex items-center gap-1">
                {(['all', 'relics', 'camps'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLayerFilter(f)}
                    className={`px-2 py-0.5 uppercase tracking-wider border cursor-pointer ${
                      layerFilter === f
                        ? 'border-[#d6b272] bg-[#d6b272]/15 text-[#f4ede0]'
                        : 'border-[#f4ede0]/15 text-[#9c907d] hover:text-[#f4ede0]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {onSetWaypoint && (
                <div className="flex items-center gap-1.5 text-[#76c5c2]">
                  {waypoint ? (
                    <button
                      type="button"
                      onClick={() => onSetWaypoint(null)}
                      className="px-1.5 py-0.5 border border-[#52c7c2]/50 hover:bg-[#52c7c2]/15 uppercase cursor-pointer"
                    >
                      Clear Pin
                    </button>
                  ) : (
                    <span className="flex items-center gap-1 text-[#8f8472]">
                      <MapPin className="w-3 h-3" /> Click map to pin
                    </span>
                  )}
                </div>
              )}
            </div>
            <svg
              data-testid="zone-map-svg"
              aria-label="Expedition map chart"
              viewBox={`0 0 ${MAP_VIEWBOX_W} ${MAP_VIEWBOX_H}`}
              className={`w-full max-w-[250px] h-auto ${onSetWaypoint ? 'cursor-crosshair' : ''}`}
              onClick={handleSvgClick}
            >
              <defs>
                <radialGradient id="fogReveal" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#d6b272" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#d6b272" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Cardinal compass ticks */}
              <g fontSize="8" fill="#8f8472" fontFamily="monospace">
                <text x="120" y="13" textAnchor="middle">N</text>
                <text x="120" y="445" textAnchor="middle">S</text>
                <text x="230" y="226" textAnchor="middle">E</text>
                <text x="10" y="226" textAnchor="middle">W</text>
                <line x1="120" y1="16" x2="120" y2="23" stroke="#d6b272" strokeOpacity="0.45" />
                <line x1="120" y1="431" x2="120" y2="437" stroke="#d6b272" strokeOpacity="0.35" />
              </g>

              {/* Procedural topographic elevation contours */}
              <g fill="none" stroke="#d6b272" strokeOpacity="0.1" strokeWidth="0.7" strokeDasharray="2 3">
                <ellipse cx="120" cy={mapY(-14)} rx="48" ry="26" />
                <ellipse cx="120" cy={mapY(-14)} rx="64" ry="38" />
                <ellipse cx="120" cy={mapY(-74)} rx="72" ry="44" stroke="#52c7c2" />
                <ellipse cx="120" cy={mapY(-136)} rx="68" ry="52" />
              </g>

              {/* Procedural topographic elevation contours */}
              <g fill="none" stroke="#d6b272" strokeOpacity="0.1" strokeWidth="0.7" strokeDasharray="2 3">
                <ellipse cx="120" cy={mapY(-14)} rx="48" ry="26" />
                <ellipse cx="120" cy={mapY(-14)} rx="64" ry="38" />
                <ellipse cx="120" cy={mapY(-74)} rx="72" ry="44" stroke="#52c7c2" />
                <ellipse cx="120" cy={mapY(-136)} rx="68" ry="52" />
              </g>

              {/* Fog-of-war revealed wash cells */}
              <g>
                {mapData.exploredCells.map((idx) => {
                  const row = Math.floor(idx / MAP_GRID_COLS);
                  const col = idx % MAP_GRID_COLS;
                  const rect = getCellRectInMap(col, row);
                  return (
                    <rect
                      key={idx}
                      x={rect.x}
                      y={rect.y}
                      width={rect.width + 0.35}
                      height={rect.height + 0.35}
                      fill="#232c36"
                      fillOpacity="0.28"
                    />
                  );
                })}
              </g>

              {/* Zone III: Astrolabe Sanctum */}
              <circle cx="120" cy={mapY(-136)} r="82" fill="#1e1610" stroke="#d6b272" strokeOpacity="0.45" strokeWidth="1.2" />
              {mapData.zone3RingsAligned.map((aligned, i) => (
                <circle
                  key={i}
                  cx="120"
                  cy={mapY(-136)}
                  r={22 + i * 16}
                  fill="none"
                  stroke={aligned ? '#f4cf78' : '#574837'}
                  strokeWidth={aligned ? '1.6' : '0.8'}
                  strokeDasharray={aligned ? undefined : '4 4'}
                  strokeOpacity={aligned ? 0.95 : 0.5}
                />
              ))}
              <text x="120" y={mapY(-167)} textAnchor="middle" fill="#a89c87" fontSize="8.5" letterSpacing="1.6">
                ZONE III · ASTROLABE
              </text>

              {/* Corridor 2->3 */}
              <rect x="106" y={mapY(-112)} width="28" height="36" fill="#161b21" stroke="#52c7c2" strokeOpacity="0.3" strokeWidth="1" />

              {/* Zone II: Flooded Cistern */}
              <rect
                x="36"
                y={mapY(-102)}
                width="168"
                height="106"
                rx="4"
                fill={mapData.waterState === 'drained' ? '#172022' : '#0f2128'}
                stroke="#52c7c2"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
              <text x="120" y={mapY(-102) + 11} textAnchor="middle" fill="#76c5c2" fontSize="7.6" letterSpacing="1.1">
                ZONE II · CISTERN ({mapData.waterState.toUpperCase()})
              </text>

              {/* Zone 2 Mirrors & Solar Beam Preview */}
              {showMechanisms && mapData.mirrors.length >= 2 && (
                <g stroke="#52c7c2" strokeOpacity="0.42" strokeWidth="1" strokeDasharray="3 2">
                  {mapData.mirrors.slice(0, -1).map((m, i) => {
                    const next = mapData.mirrors[i + 1];
                    if (!m.receivesBeam && !m.locked) return null;
                    const p1 = mapPt(m.x, m.z);
                    const p2 = mapPt(next.x, next.z);
                    const y1 = m.z <= -92 ? Math.max(p1.y, mapY(-102) + 21) : p1.y;
                    const y2 = next.z <= -92 ? Math.max(p2.y, mapY(-102) + 21) : p2.y;
                    return <line key={`beam-${m.id}`} x1={p1.x} y1={y1} x2={p2.x} y2={y2} />;
                  })}
                </g>
              )}
              {showMechanisms && mapData.mirrors.map((m) => {
                const mp = mapPt(m.x, m.z);
                const my = m.z <= -92 ? Math.max(mp.y, mapY(-102) + 21) : mp.y;
                return (
                  <g key={m.id} transform={`translate(${mp.x}, ${my})`}>
                    <rect
                      x="-3.5"
                      y="-3.5"
                      width="7"
                      height="7"
                      fill={m.locked ? '#f4cf78' : m.receivesBeam ? '#8ae3df' : '#2f3d44'}
                      stroke="#0a0d11"
                      strokeWidth="0.7"
                    />
                  </g>
                );
              })}

              {/* Corridor 1->2 + Hydraulic Gate marker */}
              <rect x="108" y={mapY(-50)} width="24" height="30" fill="#1c1914" stroke="#d6b272" strokeOpacity="0.35" strokeWidth="1" />
              <line
                x1="108"
                y1={mapY(-43)}
                x2="132"
                y2={mapY(-43)}
                stroke={mapData.zone1GateOpen ? '#52c7c2' : '#cf6b4e'}
                strokeWidth="2.4"
                strokeDasharray={mapData.zone1GateOpen ? '3 3' : undefined}
              />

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

              {/* Zone 1 Pressure Plates */}
              {showMechanisms && mapData.plates.map((pl) => {
                const pp = mapPt(pl.x, pl.z);
                return (
                  <rect
                    key={pl.id}
                    x={pp.x - 3}
                    y={pp.y - 3}
                    width="6"
                    height="6"
                    fill={pl.weighted ? '#52c7c2' : '#6c5a44'}
                    stroke="#0a0d11"
                    strokeWidth="0.6"
                  />
                );
              })}

              {/* Shards */}
              {showRelics && mapData.shards.map((sh) => {
                const sp = mapPt(sh.x, sh.z);
                const hidden = sh.inFog && !sh.collected && !mapData.scannerActive;
                if (hidden) return null;
                return (
                  <g key={sh.id}>
                    {mapData.scannerActive && !sh.collected && (
                      <circle cx={sp.x} cy={sp.y} r="7.5" fill="none" stroke="#52c7c2" strokeOpacity="0.55" strokeWidth="1" />
                    )}
                    <rect
                      x={sp.x - 2.5}
                      y={sp.y - 2.5}
                      width="5"
                      height="5"
                      transform={`rotate(45 ${sp.x} ${sp.y})`}
                      fill={sh.collected ? '#365856' : '#52c7c2'}
                      stroke="#0a0d11"
                      strokeWidth="0.6"
                    />
                  </g>
                );
              })}

              {/* Relics */}
              {showRelics && mapData.relics.map((rel) => {
                const rp = mapPt(rel.x, rel.z);
                const hidden = rel.inFog && !rel.discovered && !mapData.scannerActive;
                if (hidden) return null;
                return (
                  <g key={rel.id}>
                    {mapData.scannerActive && !rel.discovered && (
                      <circle cx={rp.x} cy={rp.y} r="8" fill="none" stroke="#f4cf78" strokeOpacity="0.6" strokeWidth="1" />
                    )}
                    <circle
                      cx={rp.x}
                      cy={rp.y}
                      r="3.2"
                      fill={rel.discovered ? '#5d4d32' : '#f4cf78'}
                      stroke="#0a0d11"
                      strokeWidth="0.7"
                    />
                  </g>
                );
              })}

              {/* Campfires (clickable fast travel) */}
              {showCamps && mapData.campfires.map((cf) => {
                const cp = mapPt(cf.x, cf.z);
                const interactive = cf.discovered && canFastTravel;
                return (
                  <g
                    key={cf.id}
                    className={interactive ? 'cursor-pointer' : undefined}
                    onClick={(ev) => {
                      if (interactive) {
                        ev.stopPropagation();
                        onFastTravel?.(cf.id);
                      }
                    }}
                  >
                    {cf.discovered && (
                      <circle
                        cx={cp.x}
                        cy={cp.y}
                        r="8"
                        fill="#e69f4c"
                        fillOpacity={canFastTravel ? '0.22' : '0.08'}
                        stroke="#e69f4c"
                        strokeOpacity={canFastTravel ? '0.8' : '0.3'}
                        strokeWidth="0.9"
                      />
                    )}
                    <circle
                      cx={cp.x}
                      cy={cp.y}
                      r="4"
                      fill={cf.discovered ? '#e69f4c' : '#574a3a'}
                      stroke="#0a0d11"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}

              {/* Custom Waypoint Pin */}
              {wpPt && (
                <g transform={`translate(${wpPt.x}, ${wpPt.y})`}>
                  <circle r="9" fill="none" stroke="#52c7c2" strokeOpacity="0.65" strokeWidth="1.2" strokeDasharray="3 2" />
                  <polygon points="0,-6 5,0 0,6 -5,0" fill="#52c7c2" stroke="#f4ede0" strokeWidth="1" />
                </g>
              )}

              {/* Player Heading Cone + Arrow */}
              <g transform={`translate(${playerPt.x}, ${playerPt.y}) rotate(${headingDeg})`}>
                <path d="M0,0 L-12,-24 A26,26 0 0,1 12,-24 Z" fill="#f4ede0" fillOpacity="0.16" />
                <polygon points="0,-7 4.5,5 0,2.5 -4.5,5" fill="#f4ede0" stroke="#0a0d11" strokeWidth="0.9" />
              </g>
            </svg>
          </div>

          <div className="md:col-span-2 flex flex-col gap-3.5 text-xs">
            <div className="flex flex-col gap-2 border-b border-[#f4ede0]/10 pb-3 font-mono tabular-nums">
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
              <div className="flex justify-between items-center pt-1 text-[11px]">
                <span className="text-[#9c907d]">Cistern Basin</span>
                <span className={`px-1.5 py-0.5 border text-[10px] tracking-wider uppercase ${waterBadgeColor}`}>
                  {mapData.waterState}
                </span>
              </div>
            </div>

            {/* Campfire Fast Travel List */}
            {onFastTravel && (
              <div className="flex flex-col gap-1.5 border-b border-[#f4ede0]/10 pb-3">
                <div className="flex items-center justify-between text-[10px] tracking-[0.16em] uppercase text-[#e69f4c]">
                  <span className="flex items-center gap-1.5"><Flame className="w-3.5 h-3.5" /> Fast Travel</span>
                  {mapData.inCombat && <span className="text-[#cf6b4e]">Blocked in combat</span>}
                </div>
                {mapData.campfires.map((cf) => (
                  <button
                    key={cf.id}
                    type="button"
                    disabled={!cf.discovered || mapData.inCombat}
                    onClick={() => onFastTravel(cf.id)}
                    className={`flex items-center justify-between px-2.5 py-1.5 text-[11px] border text-left ${
                      cf.discovered && !mapData.inCombat
                        ? 'border-[#e69f4c]/45 text-[#f4ede0] hover:border-[#e69f4c] hover:bg-[#e69f4c]/10 cursor-pointer'
                        : 'border-[#f4ede0]/10 text-[#6e6559] cursor-not-allowed'
                    }`}
                  >
                    <span>{cf.label}</span>
                    <span className="text-[9px] font-mono uppercase">
                      {cf.discovered ? 'Travel' : 'Undiscovered'}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10.5px] text-[#b8ab96]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#e69f4c] border border-[#0a0d11]" />
                <span>Campfire</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#f4cf78]" />
                <span>Relic</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rotate-45 inline-block bg-[#52c7c2]" />
                <span>Orrery Shard</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 inline-block bg-[#8ae3df] border border-[#0a0d11]" />
                <span>Prism Mirror</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 inline-block bg-[#6c5a44] border border-[#0a0d11]" />
                <span>Pressure Plate</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Compass className="w-3 h-3 text-[#f4ede0]" />
                <span>Shortcuts / Heading</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-1 py-2.5 text-xs font-semibold tracking-[0.2em] uppercase bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589] cursor-pointer"
            >
              Close Chart (M)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
