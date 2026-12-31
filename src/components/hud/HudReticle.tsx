'use client';

import { getReticlePalette } from '../../game/core/rules';
import type { HudSnapshot } from '../../game/types';

interface HudReticleProps {
  hud: HudSnapshot;
}

export function HudReticle({ hud }: HudReticleProps) {
  const pal = getReticlePalette(hud.colorblindMode);
  const bowPct = Math.max(0, Math.min(1, hud.bowDrawPct ?? 0));
  const showBowRing = hud.activeWeapon === 'bow' && bowPct > 0.03;
  const bowSweet = Boolean(hud.bowSweetSpot);
  const bowRadius = 26 - bowPct * 12;
  const bowStroke = bowSweet ? pal.bowSweet : bowPct > 0.55 ? pal.bowCharging : pal.bowBase;

  return (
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

        {/* Contracting golden -> teal bow perfect-draw ring (sweet spot 0.72–0.92) */}
        {showBowRing && (
          <svg viewBox="0 0 64 64" className="w-16 h-16 absolute pointer-events-none">
            <circle
              cx="32"
              cy="32"
              r={15.2}
              fill="none"
              stroke="rgba(82, 224, 212, 0.28)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <circle
              cx="32"
              cy="32"
              r={bowRadius}
              fill="none"
              stroke={bowStroke}
              strokeWidth={bowSweet ? '2.4' : '1.4'}
              opacity={bowSweet ? 1 : 0.85}
            />
            {bowSweet && (
              <>
                <line x1="32" y1="9" x2="32" y2="14" stroke={pal.bowSweet} strokeWidth="1.8" />
                <line x1="32" y1="50" x2="32" y2="55" stroke={pal.bowSweet} strokeWidth="1.8" />
                <line x1="9" y1="32" x2="14" y2="32" stroke={pal.bowSweet} strokeWidth="1.8" />
                <line x1="50" y1="32" x2="55" y2="32" stroke={pal.bowSweet} strokeWidth="1.8" />
              </>
            )}
            {(hud.windStrength ?? 0) > 0.1 && (
              <g
                transform={`translate(32, 32) rotate(${(((hud.windAngleRad ?? 0) * 180) / Math.PI).toFixed(1)})`}
                opacity={Math.min(0.85, 0.3 + (hud.windStrength ?? 0) * 0.28)}
              >
                <path d="M 18 -3 L 22 0 L 18 3" fill="none" stroke={pal.bowCharging} strokeWidth="1.3" />
              </g>
            )}
          </svg>
        )}

        {/* Grapple-Strike radial lock tick when a staggered enemy is in finisher range */}
        {hud.grappleStrikeTarget && (
          <svg viewBox="0 0 48 48" className="w-12 h-12 absolute pointer-events-none">
            <circle
              cx="24"
              cy="24"
              r="19"
              fill="none"
              stroke={pal.lockPrimary}
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            <path
              d="M24 2 L24 8 M24 40 L24 46 M2 24 L8 24 M40 24 L46 24"
              stroke={pal.lockAccent}
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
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
            stroke={pal.danger}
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
                    pip.kind === 'boss' ? pal.bossPip : pip.kind === 'sniper' ? pal.sniperPip : pal.enemyPip,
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
                backgroundColor: (hud.breathPct ?? 100) < 35 ? pal.danger : pal.lockPrimary,
              }}
            />
          </div>
          <span className="text-[9px] font-mono tracking-[0.16em] uppercase text-[#9debe6]">
            O2 {hud.breathPct ?? 100}%
          </span>
        </div>
      )}
    </div>
  );
}
