import { createDefaultSaveData, sanitizeSaveData } from '../core/rules';
import type { SaveData } from '../types';

const STORAGE_KEY = 'vespera_sunken_astrolabe_save_v1';

export function loadSaveData(): SaveData {
  if (typeof window === 'undefined') return createDefaultSaveData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    return sanitizeSaveData(JSON.parse(raw));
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

export function resetSaveData(): SaveData {
  const clean = createDefaultSaveData();
  persistSaveData(clean);
  return clean;
}
