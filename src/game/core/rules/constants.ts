import type {
  ArrowType,
  ColorblindMode,
  KeybindAction,
  OutfitPatina,
  WeaponDef,
  WeaponId,
  ZoneId,
} from '../../types';

export const TOTAL_RELICS = 9;
export const TOTAL_SHARDS = 6;
export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_CROUCH_HEIGHT = 1.08;
export const COYOTE_TIME = 0.14;
export const JUMP_BUFFER_TIME = 0.16;
export const FIXED_DT = 1 / 60;

/** Unified canyon breeze vector shared by vines, shrubs, pennants, hair, smoke, and dust sheets. */
export const WIND_DIR = { x: 0.78, z: -0.62 } as const;

export const BANDAGE_HEAL_AMOUNT = 45;
export const BANDAGE_DURATION_SEC = 1.2;
export const MAX_BANDAGES = 4;

export const ZONE_METADATA: Record<ZoneId, { title: string; subtitle: string }> = {
  zone1: {
    title: 'The Sun-Bleached Sluice',
    subtitle: 'Outer Basalt Canyon',
  },
  zone2: {
    title: 'Hall of Mirrors & Cistern',
    subtitle: 'Subterranean Aquifer',
  },
  zone3: {
    title: 'The Sunken Astrolabe',
    subtitle: 'Celestial Core Vault',
  },
};

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  pistols: {
    id: 'pistols',
    name: 'Kestrel-9 Twins',
    role: 'Rapid Precision',
    key: '1',
    magSize: 18,
    damage: 16,
    fireRate: 0.14,
    reloadTime: 1.05,
    range: 70,
    spread: 0.012,
    pellets: 1,
    stagger: 8,
    silent: false,
  },
  bow: {
    id: 'bow',
    name: 'Expedition Recurve',
    role: 'Silent High-Impact',
    key: '2',
    magSize: 1,
    damage: 58,
    fireRate: 0.55,
    reloadTime: 0.65,
    range: 95,
    spread: 0.002,
    pellets: 1,
    stagger: 28,
    silent: true,
  },
  scattergun: {
    id: 'scattergun',
    name: 'Trench Scattergun',
    role: 'Close-Range Stagger',
    key: '3',
    magSize: 6,
    damage: 15,
    fireRate: 0.62,
    reloadTime: 1.45,
    range: 26,
    spread: 0.075,
    pellets: 6,
    stagger: 42,
    silent: false,
  },
};

export interface ArrowTypeDef {
  id: ArrowType;
  label: string;
  shortLabel: string;
  color: string;
  hex: number;
  summary: string;
}

export const ARROW_TYPE_DEFS: Record<ArrowType, ArrowTypeDef> = {
  standard: {
    id: 'standard',
    label: 'Broadhead Arrow',
    shortLabel: 'STD',
    color: '#d6b272',
    hex: 0xd6b272,
    summary: 'Silent armor-piercing expedition shaft.',
  },
  fire: {
    id: 'fire',
    label: 'Pitch-Fire Arrow',
    shortLabel: 'FIRE',
    color: '#ff8a3d',
    hex: 0xff7a2e,
    summary: 'Ignites targets for burn damage and scatters cavern wolves.',
  },
  emp: {
    id: 'emp',
    label: 'EMP-Resonance Arrow',
    shortLabel: 'EMP',
    color: '#52e0d4',
    hex: 0x45e8dc,
    summary: 'Shreds Breacher shields and overloads Bronze Sentinel vents.',
  },
};

export interface OutfitPatinaDef {
  id: OutfitPatina;
  name: string;
  subtitle: string;
  tankHex: number;
  vestHex: number;
  trouserHex: number;
  scarfHex: number;
  swatch: string;
}

export const OUTFIT_PATINAS: OutfitPatinaDef[] = [
  {
    id: 'classic',
    name: 'Sun-Bleached Khaki',
    subtitle: 'Charter Field Standard',
    tankHex: 0x3f5448,
    vestHex: 0x5c4f3d,
    trouserHex: 0x9b896a,
    scarfHex: 0xb85236,
    swatch: '#9b896a',
  },
  {
    id: 'slate',
    name: 'Cistern Slate',
    subtitle: 'Aquifer Recon Weave',
    tankHex: 0x263f47,
    vestHex: 0x3a464f,
    trouserHex: 0x627078,
    scarfHex: 0x43a8a6,
    swatch: '#4c757e',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Relic',
    subtitle: 'Zenith Vault Regalia',
    tankHex: 0x222026,
    vestHex: 0x3b3124,
    trouserHex: 0x2e2a28,
    scarfHex: 0xd6b272,
    swatch: '#d6b272',
  },
];

export const DEFAULT_KEYBINDS: Record<KeybindAction, string> = {
  interact: 'KeyE',
  scanner: 'KeyV',
  focus: 'KeyF',
  reload: 'KeyR',
  bandage: 'KeyH',
  distraction: 'KeyG',
  shoulderSwap: 'KeyQ',
};

export const KEYBIND_LABELS: { action: KeybindAction; label: string }[] = [
  { action: 'interact', label: 'Interact / Grapple' },
  { action: 'scanner', label: 'Ocular Pulse' },
  { action: 'focus', label: 'Focus Slow-Mo' },
  { action: 'reload', label: 'Reload' },
  { action: 'bandage', label: 'Bandage' },
  { action: 'distraction', label: 'Throw Pebble' },
  { action: 'shoulderSwap', label: 'Swap Shoulder' },
];

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

export interface ReticlePalette {
  bowBase: string;
  bowCharging: string;
  bowSweet: string;
  lockPrimary: string;
  lockAccent: string;
  danger: string;
  bossPip: string;
  sniperPip: string;
  enemyPip: string;
}

export function getReticlePalette(mode: ColorblindMode = 'default'): ReticlePalette {
  if (mode === 'deuteranopia' || mode === 'protanopia') {
    return {
      bowBase: '#f4d38c',
      bowCharging: '#ffb000',
      bowSweet: '#64b5ff',
      lockPrimary: '#64b5ff',
      lockAccent: '#ffb000',
      danger: '#dc267f',
      bossPip: '#ffb000',
      sniperPip: '#64b5ff',
      enemyPip: '#fe6100',
    };
  }
  if (mode === 'tritanopia') {
    return {
      bowBase: '#f4ede0',
      bowCharging: '#ff8a80',
      bowSweet: '#00e5ff',
      lockPrimary: '#00e5ff',
      lockAccent: '#ff5252',
      danger: '#ff5252',
      bossPip: '#ffab40',
      sniperPip: '#00e5ff',
      enemyPip: '#ff5252',
    };
  }
  return {
    bowBase: '#d6b272',
    bowCharging: '#f4c65c',
    bowSweet: '#52e0d4',
    lockPrimary: '#52c7c2',
    lockAccent: '#f4c052',
    danger: '#e85842',
    bossPip: '#f4a842',
    sniperPip: '#52c7c2',
    enemyPip: '#e85842',
  };
}
