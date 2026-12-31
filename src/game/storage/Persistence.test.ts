import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSaveData, persistCheckpoint, persistSaveData, resetSaveData } from './Persistence.ts';
import { CHRONICLE_RELICS, createDefaultSaveData } from '../core/rules.ts';

function createMockWindow() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  return {
    store,
    win: { localStorage: mockStorage } as unknown as Window & typeof globalThis,
  };
}

test('Persistence falls back to defaults when window is absent or storage is corrupt', () => {
  const prevWindow = (globalThis as { window?: Window }).window;
  try {
    delete (globalThis as { window?: Window }).window;
    const def = loadSaveData();
    assert.equal(def.discoveredRelics.length, 0);

    const { store, win } = createMockWindow();
    (globalThis as { window?: Window }).window = win;
    store.set('vespera_sunken_astrolabe_save_v3', '{not valid json');
    const recovered = loadSaveData();
    assert.equal(recovered.version, def.version);
  } finally {
    if (prevWindow !== undefined) (globalThis as { window?: Window }).window = prevWindow;
    else delete (globalThis as { window?: Window }).window;
  }
});

test('Persistence round-trips save data, checkpoints, and resets cleanly', () => {
  const prevWindow = (globalThis as { window?: Window }).window;
  try {
    const { win } = createMockWindow();
    (globalThis as { window?: Window }).window = win;

    const realRelicId = CHRONICLE_RELICS[0].id;
    const base = createDefaultSaveData();
    base.discoveredRelics.push(realRelicId);
    persistSaveData(base);

    const withCp = persistCheckpoint(base, {
      zone: 'zone2',
      x: 1,
      y: -2,
      z: -62,
      yaw: 0.5,
      zone1GateOpen: true,
      zone2WaterLow: true,
      zone2Solved: false,
      zone3RingsAligned: [true, false, false],
      savedAt: 123456,
    });
    assert.equal(withCp.checkpoint?.zone, 'zone2');

    const loaded = loadSaveData();
    assert.deepEqual(loaded.discoveredRelics, [realRelicId]);
    assert.equal(loaded.checkpoint?.zone2WaterLow, true);
    assert.deepEqual(loaded.checkpoint?.zone3RingsAligned, [true, false, false]);

    const cleaned = resetSaveData();
    assert.equal(cleaned.discoveredRelics.length, 0);
    assert.equal(cleaned.checkpoint, null);
  } finally {
    if (prevWindow !== undefined) (globalThis as { window?: Window }).window = prevWindow;
    else delete (globalThis as { window?: Window }).window;
  }
});

test('Persistence migrates legacy saves missing colorblindMode and keybinds and rejects invalid codes', () => {
  const prevWindow = (globalThis as { window?: Window }).window;
  try {
    const { store, win } = createMockWindow();
    (globalThis as { window?: Window }).window = win;

    // Legacy v3 save without new accessibility fields
    store.set(
      'vespera_sunken_astrolabe_save_v3',
      JSON.stringify({
        version: 3,
        discoveredRelics: [],
        collectedShards: [],
        spentShards: 0,
        settings: {
          combatDifficulty: 'raider',
          colorblindMode: 'not_a_mode',
          keybinds: {
            interact: 'KeyK',
            scanner: 'INVALID_SCRIPT',
          },
        },
      })
    );
    const loaded = loadSaveData();
    assert.equal(loaded.settings.colorblindMode, 'default');
    assert.equal(loaded.settings.keybinds.interact, 'KeyK');
    assert.equal(loaded.settings.keybinds.scanner, 'KeyV');

    // Valid colorblind mode round-trips
    loaded.settings.colorblindMode = 'deuteranopia';
    persistSaveData(loaded);
    const reloaded = loadSaveData();
    assert.equal(reloaded.settings.colorblindMode, 'deuteranopia');
  } finally {
    if (prevWindow !== undefined) (globalThis as { window?: Window }).window = prevWindow;
    else delete (globalThis as { window?: Window }).window;
  }
});

