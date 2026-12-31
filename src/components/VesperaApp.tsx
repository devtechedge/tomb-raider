'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GameEngine,
  type PerfStats,
  type ProjectionFrame,
  type ZoneMapSnapshot,
} from '../game/core/GameEngine';
import { INITIAL_HUD } from '../game/core/HudAssembler';
import { createDefaultSaveData } from '../game/core/rules';
import type { GameSettings, HudSnapshot, SaveData, UpgradeId, WeaponId } from '../game/types';
import GameHUD from './GameHUD';
import MainMenu from './MainMenu';
import {
  CampfireModal,
  PauseModal,
  PhotoModeOverlay,
  RelicsModal,
  RunSummaryModal,
  SettingsModal,
  ZoneMapModal,
} from './Modals';

export default function VesperaApp() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const projectionHandlerRef = useRef<((frame: ProjectionFrame) => void) | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [save, setSave] = useState<SaveData>(() => createDefaultSaveData());
  const [mapSnapshot, setMapSnapshot] = useState<ZoneMapSnapshot | null>(null);
  const [waypoint, setWaypoint] = useState<{ x: number; z: number } | null>(null);
  const [perfEnabled, setPerfEnabled] = useState(false);
  const [perfStats, setPerfStats] = useState<PerfStats | null>(null);

  useEffect(() => {
    if (hud.mode === 'map' && engineRef.current) {
      setMapSnapshot(engineRef.current.getMapSnapshot());
    }
  }, [hud.mode]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine(
      el,
      (snapshot) => setHud(snapshot),
      (nextSave) => setSave(nextSave)
    );
    engine.setProjectionCallback((frame) => {
      projectionHandlerRef.current?.(frame);
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame(false);
    }
    const wantPerf = params.get('perf') === '1';
    setPerfEnabled(wantPerf);
    let perfTimer: number | null = null;
    if (wantPerf) {
      setPerfStats(engine.getPerfStats());
      perfTimer = window.setInterval(() => {
        if (engineRef.current) {
          setPerfStats(engineRef.current.getPerfStats());
        }
      }, 250);
    }

    return () => {
      if (perfTimer !== null) window.clearInterval(perfTimer);
      engine.setProjectionCallback(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const openSettingsFrom = (origin: 'title' | 'paused') => {
    engineRef.current?.openSettings(origin);
  };

  const openRelicsFrom = (origin: 'title' | 'paused') => {
    engineRef.current?.openRelics(origin);
  };

  const closeOverlay = () => {
    engineRef.current?.closeModal();
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    engineRef.current?.updateSettings(partial);
  };

  const handlePurchaseUpgrade = (id: UpgradeId) => {
    engineRef.current?.purchaseUpgrade(id);
  };

  const registerProjection = useCallback((cb: ((frame: ProjectionFrame) => void) | null) => {
    projectionHandlerRef.current = cb;
  }, []);

  const handleSelectWeapon = (id: WeaponId) => {
    engineRef.current?.switchWeapon(id);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0e11]">
      {/* Isolated WebGL canvas container outside sibling HUD overlays */}
      <div
        ref={mountRef}
        data-testid="vespera-canvas"
        className="absolute inset-0 w-full h-full"
      />

      {hud.mode === 'title' && (
        <MainMenu
          save={save}
          onPlay={() => engineRef.current?.startNewGame()}
          onContinue={() => engineRef.current?.continueFromSavedCheckpoint()}
          onOpenSettings={() => openSettingsFrom('title')}
          onOpenRelics={() => openRelicsFrom('title')}
        />
      )}

      {hud.mode === 'playing' && (
        <GameHUD
          hud={hud}
          muted={save.settings.muted}
          showTimer={save.settings.showSpeedrunTimer}
          registerProjection={registerProjection}
          onPause={() => engineRef.current?.setMode('paused')}
          onRestart={() => engineRef.current?.startNewGame()}
          onToggleMute={() => handleUpdateSettings({ muted: !save.settings.muted })}
          onPhotoMode={() => engineRef.current?.setMode('photo')}
          onOpenMap={() => engineRef.current?.openMap('playing')}
          onSelectWeapon={handleSelectWeapon}
          onCycleArrowType={() => engineRef.current?.cycleArrowType()}
          onTouchMove={(dx, dz) => engineRef.current?.touchMove(dx, dz)}
          onTouchLook={(dx, dy) => engineRef.current?.touchLook(dx, dy)}
          onTouchAction={(action) => engineRef.current?.touchAction(action)}
        />
      )}

      {hud.mode === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resumeGame()}
          onReloadCheckpoint={() => engineRef.current?.reloadLastCheckpoint()}
          canReloadCheckpoint={Boolean(hud.checkpointActive) && !save.settings.ngPlus.oneLife}
          onMap={() => engineRef.current?.openMap('paused')}
          onSettings={() => openSettingsFrom('paused')}
          onRelics={() => openRelicsFrom('paused')}
          onPhoto={() => engineRef.current?.setMode('photo')}
          onRestart={() => engineRef.current?.startNewGame()}
          onTitle={() => engineRef.current?.setMode('title')}
        />
      )}

      {hud.mode === 'campfire' && (
        <CampfireModal
          save={save}
          onPurchase={handlePurchaseUpgrade}
          onSetPatina={(p) => engineRef.current?.setPatina(p)}
          onSetScarf={(sf) => engineRef.current?.setScarfFinish(sf)}
          onResupply={() => engineRef.current?.resupplyAtCampfire()}
          onClose={() => engineRef.current?.resumeGame()}
        />
      )}

      {hud.mode === 'settings' && (
        <SettingsModal
          save={save}
          onUpdate={handleUpdateSettings}
          onResetSaveData={() => engineRef.current?.resetSaveData()}
          onClose={closeOverlay}
        />
      )}

      {hud.mode === 'relics' && <RelicsModal save={save} onClose={closeOverlay} />}

      {hud.mode === 'map' && mapSnapshot && (
        <ZoneMapModal
          mapData={mapSnapshot}
          waypoint={waypoint}
          onSetWaypoint={(wp) => {
            setWaypoint(wp);
            engineRef.current?.setCustomWaypoint(wp);
          }}
          onFastTravel={(campfireId) => {
            engineRef.current?.fastTravelToCampfire(campfireId);
          }}
          onClose={closeOverlay}
        />
      )}

      {hud.mode === 'photo' && (
        <PhotoModeOverlay
          filter={hud.photoFilter}
          onSetFilter={(f) => engineRef.current?.setPhotoFilter(f)}
          onSetFov={(fov) => engineRef.current?.setPhotoFov(fov)}
          onSetRoll={(deg) => engineRef.current?.setPhotoRoll(deg)}
          onSetAperture={(ap) => engineRef.current?.setPhotoAperture(ap)}
          onSetFocalDist={(d) => engineRef.current?.setPhotoFocalDist(d)}
          onSetTimeOfDay={(a) => engineRef.current?.setPhotoTimeOfDay(a)}
          onSetBokehEnabled={(on) => engineRef.current?.setPhotoBokehEnabled(on)}
          onCaptureScreenshot={() => engineRef.current?.captureScreenshot()}
          onExit={() => engineRef.current?.resumeGame()}
        />
      )}

      {hud.mode === 'gameover' && hud.runStats && (
        <RunSummaryModal
          stats={hud.runStats}
          onRestart={() => engineRef.current?.startNewGame()}
          onTitle={() => engineRef.current?.setMode('title')}
        />
      )}

      {perfEnabled && perfStats && (
        <div
          data-testid="perf-overlay"
          className="fixed top-20 left-4 z-50 pointer-events-none bg-[#0a0d11]/90 border border-[#52c7c2]/45 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[#d9f3f1] tabular-nums"
        >
          <div className="text-[#52c7c2] font-semibold tracking-wider">
            {perfStats.fps} FPS · {perfStats.frameMs} ms
          </div>
          <div>
            DC {perfStats.drawCalls} · TRI {perfStats.triangles.toLocaleString()}
          </div>
          <div>
            FX {perfStats.activeParticles} · {perfStats.qualityTier} @{perfStats.pixelRatio}x
          </div>
          <div>MUS {perfStats.musicState.toUpperCase()}</div>
        </div>
      )}
    </main>
  );
}
