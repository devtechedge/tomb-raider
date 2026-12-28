'use client';

import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/core/GameEngine';
import { createDefaultSaveData, ZONE_METADATA } from '../game/core/rules';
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
} from './Modals';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  zone: 'zone1',
  zoneTitle: ZONE_METADATA.zone1.title,
  zoneSubtitle: ZONE_METADATA.zone1.subtitle,
  hp: 100,
  maxHp: 100,
  ghostHp: 100,
  focus: 55,
  maxFocus: 100,
  focusActive: false,
  focusCombo: 0,
  stamina: 100,
  traversal: 'idle',
  activeWeapon: 'pistols',
  weapons: {
    pistols: { id: 'pistols', ammo: 18, reserve: 180, reloading: false, reloadTimer: 0, fireCooldown: 0, unlocked: true },
    bow: { id: 'bow', ammo: 1, reserve: 24, reloading: false, reloadTimer: 0, fireCooldown: 0, unlocked: true },
    scattergun: { id: 'scattergun', ammo: 6, reserve: 30, reloading: false, reloadTimer: 0, fireCooldown: 0, unlocked: true },
  },
  aiming: false,
  pointerLocked: false,
  scannerActive: false,
  scannerCooldownPct: 1,
  elapsedSec: 0,
  zoneSplits: { zone1: null, zone2: null, zone3: null },
  relicsFound: 0,
  totalRelics: 9,
  shardsAvailable: 0,
  shardsTotal: 6,
  mirrorsAligned: 0,
  mirrorsTotal: 3,
  astrolabeProgress: 0,
  prompt: null,
  boss: null,
  toast: null,
  hitMarker: 0,
  critMarker: 0,
  damageFlash: 0,
  photoFilter: 'natural',
  weakpoints: [],
  zone1GateOpen: false,
  zone2WaterLow: false,
  zone2Solved: false,
  zone3RingsAligned: 0,
  runStats: null,
  hasCompletedOnce: false,
};

export default function VesperaApp() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const previousModalOriginRef = useRef<'title' | 'paused'>('title');

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [save, setSave] = useState<SaveData>(() => createDefaultSaveData());

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine(
      el,
      (snapshot) => setHud(snapshot),
      (nextSave) => setSave(nextSave)
    );
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const canvasFilter =
    hud.mode === 'photo'
      ? hud.photoFilter === 'golden'
        ? 'sepia(0.32) saturate(1.25) contrast(1.06)'
        : hud.photoFilter === 'monochrome'
        ? 'grayscale(1) contrast(1.18)'
        : hud.photoFilter === 'indigo'
        ? 'hue-rotate(185deg) saturate(0.82) contrast(1.1)'
        : 'none'
      : hud.focusActive
      ? 'saturate(0.42) contrast(1.12)'
      : 'none';

  const openSettingsFrom = (origin: 'title' | 'paused') => {
    previousModalOriginRef.current = origin;
    engineRef.current?.setMode('settings');
  };

  const openRelicsFrom = (origin: 'title' | 'paused') => {
    previousModalOriginRef.current = origin;
    engineRef.current?.setMode('relics');
  };

  const closeOverlay = () => {
    engineRef.current?.setMode(previousModalOriginRef.current);
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    engineRef.current?.updateSettings(partial);
  };

  const handlePurchaseUpgrade = (id: UpgradeId) => {
    engineRef.current?.purchaseUpgrade(id);
  };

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
        style={{ filter: canvasFilter, transition: 'filter 180ms ease' }}
      />

      {hud.mode === 'title' && (
        <MainMenu
          save={save}
          onPlay={() => engineRef.current?.startNewGame()}
          onOpenSettings={() => openSettingsFrom('title')}
          onOpenRelics={() => openRelicsFrom('title')}
        />
      )}

      {hud.mode === 'playing' && (
        <GameHUD
          hud={hud}
          muted={save.settings.muted}
          showTimer={save.settings.showSpeedrunTimer}
          onPause={() => engineRef.current?.setMode('paused')}
          onRestart={() => engineRef.current?.startNewGame()}
          onToggleMute={() => handleUpdateSettings({ muted: !save.settings.muted })}
          onPhotoMode={() => engineRef.current?.setMode('photo')}
          onSelectWeapon={handleSelectWeapon}
          onTouchAction={(action) => engineRef.current?.touchAction(action)}
        />
      )}

      {hud.mode === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resumeGame()}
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
          onClose={() => engineRef.current?.resumeGame()}
        />
      )}

      {hud.mode === 'settings' && (
        <SettingsModal save={save} onUpdate={handleUpdateSettings} onClose={closeOverlay} />
      )}

      {hud.mode === 'relics' && <RelicsModal save={save} onClose={closeOverlay} />}

      {hud.mode === 'photo' && (
        <PhotoModeOverlay
          filter={hud.photoFilter}
          onSetFilter={(f) => engineRef.current?.setPhotoFilter(f)}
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
    </main>
  );
}
