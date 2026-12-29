import { createDefaultSaveData, sanitizeSaveData } from '../core/rules';
import type { CheckpointState, SaveData } from '../types';

const STORAGE_KEY = 'vespera_sunken_astrolabe_save_v3';
const LEGACY_STORAGE_KEY_V2 = 'vespera_sunken_astrolabe_save_v2';
const LEGACY_STORAGE_KEY_V1 = 'vespera_sunken_astrolabe_save_v1';

export function loadSaveData(): SaveData {
  if (typeof window === 'undefined') return createDefaultSaveData();
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY_V2) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY_V1);
    if (!raw) return createDefaultSaveData();
    const migrated = sanitizeSaveData(JSON.parse(raw));
    if (!window.localStorage.getItem(STORAGE_KEY)) {
      persistSaveData(migrated);
    }
    return migrated;
  } catch {
    return createDefaultSaveData();
  }
}

export function persistSaveData(data: SaveData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function persistCheckpoint(data: SaveData, checkpoint: CheckpointState | null): SaveData {
  const next: SaveData = { ...data, checkpoint };
  persistSaveData(next);
  return next;
}

export function resetSaveData(): SaveData {
  const clean = createDefaultSaveData();
  persistSaveData(clean);
  return clean;
}
