import type {
  AABB,
  CheckpointState,
  ChronicleRelicDef,
  ColorblindMode,
  CombatDifficulty,
  GameSettings,
  GraphicsQuality,
  KeybindAction,
  MasteryMedal,
  OrreryShardDef,
  PuzzleDifficulty,
  SaveData,
  UpgradeDefinition,
  UpgradeId,
  UpgradeLevels,
  Vec3Like,
  WeaponDef,
  WeaponId,
  ZoneId,
} from '../types';

export const TOTAL_RELICS = 9;
export const TOTAL_SHARDS = 6;
export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_CROUCH_HEIGHT = 1.08;
export const COYOTE_TIME = 0.14;
export const JUMP_BUFFER_TIME = 0.16;
export const FIXED_DT = 1 / 60;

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

/** Shared upgrade math helpers so tooltips and runtime physics never diverge. */
export function getScannerRange(level: number): number {
  return 34 + Math.max(0, level) * 12;
}

export function getScannerEchoDuration(level: number): number {
  return 4 + Math.max(0, level) * 1.5;
}

export function getBowDrawMultiplier(level: number): number {
  return Math.max(0.4, 1 - Math.max(0, level) * 0.16);
}

export function getBowReloadSpeedMultiplier(level: number): number {
  return 1 + Math.max(0, level) * 0.18;
}

export function normalizeGraphicsQuality(raw: unknown): GraphicsQuality {
  if (raw === 'auto' || raw === 'low' || raw === 'medium' || raw === 'high') {
    return raw;
  }
  // Backwards-compatible migration from legacy save values
  if (raw === 'ultra') return 'high';
  if (raw === 'balanced') return 'medium';
  if (raw === 'performance') return 'low';
  return 'auto';
}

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

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    id: 'grappleRange',
    name: 'Kinetix-IV Tether',
    description: 'Extends magnetic piton lock-on range and winch pull speed.',
    maxLevel: 3,
    costs: [1, 1, 2],
    statLabel: (lvl) => `${20 + lvl * 4}m range · +${lvl * 14}% speed`,
  },
  {
    id: 'recoilControl',
    name: 'Compensated Grips',
    description: 'Reduces dual-pistol bloom and accelerates weapon recovery.',
    maxLevel: 3,
    costs: [1, 1, 2],
    statLabel: (lvl) => `-${lvl * 22}% spread · +${lvl * 12}% damage`,
  },
  {
    id: 'focusDuration',
    name: 'Flow Conditioning',
    description: 'Expands Focus reserve and boosts gain from acrobatic dodges.',
    maxLevel: 3,
    costs: [1, 2, 2],
    statLabel: (lvl) => `+${lvl * 25}% gauge · +${lvl * 20}% gain`,
  },
  {
    id: 'scannerRadius',
    name: 'Ocular Harmonics',
    description: 'Widens the archaeological pulse radius and echo duration.',
    maxLevel: 3,
    costs: [1, 1, 1],
    statLabel: (lvl) => `${getScannerRange(lvl)}m wave · ${getScannerEchoDuration(lvl)}s echo`,
  },
  {
    id: 'bowDrawSpeed',
    name: 'Composite Limbs',
    description: 'Shortens recurve draw/reload time and sharpens armor-pierce bonus.',
    maxLevel: 3,
    costs: [1, 1, 2],
    statLabel: (lvl) =>
      `-${Math.round((1 - getBowDrawMultiplier(lvl)) * 100)}% draw · +${Math.round(
        (getBowReloadSpeedMultiplier(lvl) - 1) * 100
      )}% reload · +${lvl * 15}% crit`,
  },
];

export const CHRONICLE_RELICS: ChronicleRelicDef[] = [
  {
    id: 'relic_sun_tablet',
    name: 'Tablet of First Tide',
    zone: 'zone1',
    era: 'Pre-Bronze Dynasty I',
    inscription: 'When the canyon drinks the monsoon, the bronze wheel wakes the sky.',
    position: { x: -12, y: 1.1, z: -8 },
  },
  {
    id: 'relic_surveyor_sextant',
    name: 'Broken Surveyor Sextant',
    zone: 'zone1',
    era: 'Obsidian Charter Survey',
    inscription: 'Stamped 04-C. The vault responds to harmonic light, not dynamite.',
    position: { x: 13.5, y: 3.1, z: -24 },
  },
  {
    id: 'relic_basalt_seal',
    name: 'Basalt Sluice Seal',
    zone: 'zone1',
    era: 'Aquifer Keepers',
    inscription: 'Two stones to weigh the river; one hand to lift the gate.',
    position: { x: -10.5, y: 1.1, z: -38 },
  },
  {
    id: 'relic_prism_lens',
    name: 'Amber Quartz Prism',
    zone: 'zone2',
    era: 'Optic Guild',
    inscription: 'Three reflections pierce the deep; the fourth reveals the kingless shrine.',
    position: { x: -15.5, y: -1.9, z: -72 },
  },
  {
    id: 'relic_cistern_urn',
    name: 'Flooded Cistern Amphora',
    zone: 'zone2',
    era: 'Pre-Bronze Dynasty II',
    inscription: 'Lower the dark basin before seeking the hanging brass ring.',
    position: { x: -6.5, y: -3.05, z: -88.5 },
  },
  {
    id: 'relic_scribe_chisel',
    name: 'Verdigris Scribe Chisel',
    zone: 'zone2',
    era: 'Vault Masons',
    inscription: 'No painted mark guided our feet—only sunlit stone worn smooth.',
    position: { x: 0, y: 1.6, z: -96 },
  },
  {
    id: 'relic_orrery_key',
    name: 'Outer Ring Key',
    zone: 'zone3',
    era: 'Celestial Architects',
    inscription: 'Align the sun, the cistern, and the zenith to unseat the Sentinel.',
    position: { x: -18, y: -1.8, z: -130 },
  },
  {
    id: 'relic_charter_dossier',
    name: 'Charter Field Ledger',
    zone: 'zone3',
    era: 'Obsidian Charter',
    inscription: 'Warning: Dorsal vents flare amber after each seismic charge.',
    position: { x: 18, y: -1.8, z: -130 },
  },
  {
    id: 'relic_astrolabe_crest',
    name: 'Crown of Vespera',
    zone: 'zone3',
    era: 'Pre-Bronze Zenith',
    inscription: 'The star-engine measures no empire—only the patience of stone.',
    position: { x: 0, y: 1.2, z: -156 },
  },
];

export const ORRERY_SHARDS: OrreryShardDef[] = [
  { id: 'shard_1', zone: 'zone1', position: { x: 6.5, y: 1.0, z: -14 } },
  { id: 'shard_2', zone: 'zone1', position: { x: -7.5, y: 2.2, z: -31 } },
  { id: 'shard_3', zone: 'zone2', position: { x: -9.5, y: -1.9, z: -64 } },
  { id: 'shard_4', zone: 'zone2', position: { x: 11, y: -1.9, z: -86 } },
  { id: 'shard_5', zone: 'zone3', position: { x: -12, y: -1.8, z: -122 } },
  { id: 'shard_6', zone: 'zone3', position: { x: 12, y: -1.8, z: -146 } },
];

export const DEFAULT_UPGRADES: UpgradeLevels = {
  grappleRange: 0,
  recoilControl: 0,
  focusDuration: 0,
  scannerRadius: 0,
  bowDrawSpeed: 0,
};

export const DEFAULT_SETTINGS: GameSettings = {
  combatDifficulty: 'raider',
  puzzleDifficulty: 'standard',
  graphicsQuality: 'auto',
  showSpeedrunTimer: true,
  muted: false,
  masterVolume: 0.75,
  musicVolume: 0.75,
  sfxVolume: 0.85,
  ambienceVolume: 0.7,
  mouseSensitivity: 1.0,
  invertY: false,
  aimMode: 'hold',
  crouchMode: 'hold',
  sprintMode: 'hold',
  baseFov: 58,
  reducedMotion: false,
  audioCaptions: false,
  highContrastScanner: false,
  colorblindMode: 'default',
  keybinds: { ...DEFAULT_KEYBINDS },
  ngPlus: {
    oneLife: false,
    darknessDescent: false,
    glassCannon: false,
  },
};

export function createDefaultSaveData(): SaveData {
  return {
    version: 3,
    discoveredRelics: [],
    collectedShards: [],
    spentShards: 0,
    upgrades: { ...DEFAULT_UPGRADES },
    bestClearTimeSec: null,
    bestSplits: { zone1: null, zone2: null, zone3: null },
    bestMedal: 'none',
    hasCompletedOnce: false,
    highestZone: 'zone1',
    checkpoint: null,
    settings: {
      ...DEFAULT_SETTINGS,
      keybinds: { ...DEFAULT_KEYBINDS },
      ngPlus: { ...DEFAULT_SETTINGS.ngPlus },
    },
  };
}

export function sanitizeCheckpoint(raw: unknown): CheckpointState | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<CheckpointState>;
  const zone: ZoneId = c.zone === 'zone2' || c.zone === 'zone3' ? c.zone : 'zone1';
  if (
    typeof c.x !== 'number' ||
    !Number.isFinite(c.x) ||
    typeof c.y !== 'number' ||
    !Number.isFinite(c.y) ||
    typeof c.z !== 'number' ||
    !Number.isFinite(c.z)
  ) {
    return null;
  }
  const rings = Array.isArray(c.zone3RingsAligned) && c.zone3RingsAligned.length === 3
    ? ([Boolean(c.zone3RingsAligned[0]), Boolean(c.zone3RingsAligned[1]), Boolean(c.zone3RingsAligned[2])] as [
        boolean,
        boolean,
        boolean,
      ])
    : ([false, false, false] as [boolean, boolean, boolean]);
  return {
    zone,
    x: Math.max(-45, Math.min(45, c.x)),
    y: Math.max(-10, Math.min(20, c.y)),
    z: Math.max(-170, Math.min(20, c.z)),
    yaw: typeof c.yaw === 'number' && Number.isFinite(c.yaw) ? c.yaw : 0,
    zone1GateOpen: Boolean(c.zone1GateOpen),
    zone2WaterLow: Boolean(c.zone2WaterLow),
    zone2Solved: Boolean(c.zone2Solved),
    zone3RingsAligned: rings,
    savedAt: typeof c.savedAt === 'number' && Number.isFinite(c.savedAt) ? c.savedAt : Date.now(),
  };
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const base = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;

  const validRelics = new Set(CHRONICLE_RELICS.map((x) => x.id));
  const validShards = new Set(ORRERY_SHARDS.map((x) => x.id));

  base.discoveredRelics = Array.isArray(r.discoveredRelics)
    ? Array.from(new Set(r.discoveredRelics.filter((id) => typeof id === 'string' && validRelics.has(id))))
    : [];
  base.collectedShards = Array.isArray(r.collectedShards)
    ? Array.from(new Set(r.collectedShards.filter((id) => typeof id === 'string' && validShards.has(id))))
    : [];

  base.spentShards =
    typeof r.spentShards === 'number' && Number.isFinite(r.spentShards)
      ? Math.max(0, Math.min(base.collectedShards.length, Math.floor(r.spentShards)))
      : 0;

  if (r.upgrades && typeof r.upgrades === 'object') {
    for (const def of UPGRADE_DEFS) {
      const val = (r.upgrades as Partial<UpgradeLevels>)[def.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        base.upgrades[def.id] = Math.max(0, Math.min(def.maxLevel, Math.floor(val)));
      }
    }
  }

  base.bestClearTimeSec =
    typeof r.bestClearTimeSec === 'number' && Number.isFinite(r.bestClearTimeSec) && r.bestClearTimeSec > 0
      ? r.bestClearTimeSec
      : null;

  if (r.bestSplits && typeof r.bestSplits === 'object') {
    const bs = r.bestSplits as Partial<SaveData['bestSplits']>;
    const okSplit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    base.bestSplits = {
      zone1: okSplit(bs.zone1),
      zone2: okSplit(bs.zone2),
      zone3: okSplit(bs.zone3),
    };
  }

  const medals: MasteryMedal[] = ['none', 'bronze', 'silver', 'gold', 'obsidian'];
  base.bestMedal = medals.includes(r.bestMedal as MasteryMedal) ? (r.bestMedal as MasteryMedal) : 'none';
  base.hasCompletedOnce = Boolean(r.hasCompletedOnce);
  base.highestZone = r.highestZone === 'zone2' || r.highestZone === 'zone3' ? r.highestZone : 'zone1';
  base.checkpoint = sanitizeCheckpoint(r.checkpoint);

  if (r.settings && typeof r.settings === 'object') {
    const s = r.settings as Partial<GameSettings> & { graphicsQuality?: unknown };
    if (s.combatDifficulty === 'explorer' || s.combatDifficulty === 'raider' || s.combatDifficulty === 'apex') {
      base.settings.combatDifficulty = s.combatDifficulty;
    }
    if (s.puzzleDifficulty === 'guided' || s.puzzleDifficulty === 'standard' || s.puzzleDifficulty === 'purist') {
      base.settings.puzzleDifficulty = s.puzzleDifficulty;
    }
    base.settings.graphicsQuality = normalizeGraphicsQuality(s.graphicsQuality);
    if (typeof s.showSpeedrunTimer === 'boolean') base.settings.showSpeedrunTimer = s.showSpeedrunTimer;
    if (typeof s.muted === 'boolean') base.settings.muted = s.muted;
    const clampUnit = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
    base.settings.masterVolume = clampUnit(s.masterVolume, base.settings.masterVolume);
    base.settings.musicVolume = clampUnit(s.musicVolume, base.settings.musicVolume);
    base.settings.sfxVolume = clampUnit(s.sfxVolume, base.settings.sfxVolume);
    base.settings.ambienceVolume = clampUnit(s.ambienceVolume, base.settings.ambienceVolume);
    if (typeof s.mouseSensitivity === 'number' && Number.isFinite(s.mouseSensitivity)) {
      base.settings.mouseSensitivity = Math.max(0.25, Math.min(2.5, s.mouseSensitivity));
    }
    if (typeof s.invertY === 'boolean') base.settings.invertY = s.invertY;
    if (s.aimMode === 'hold' || s.aimMode === 'toggle') base.settings.aimMode = s.aimMode;
    if (s.crouchMode === 'hold' || s.crouchMode === 'toggle') base.settings.crouchMode = s.crouchMode;
    if (s.sprintMode === 'hold' || s.sprintMode === 'toggle') base.settings.sprintMode = s.sprintMode;
    if (typeof s.baseFov === 'number' && Number.isFinite(s.baseFov)) {
      base.settings.baseFov = Math.max(48, Math.min(78, Math.round(s.baseFov)));
    }
    if (typeof s.reducedMotion === 'boolean') base.settings.reducedMotion = s.reducedMotion;
    if (typeof s.audioCaptions === 'boolean') base.settings.audioCaptions = s.audioCaptions;
    if (typeof s.highContrastScanner === 'boolean') base.settings.highContrastScanner = s.highContrastScanner;
    if (
      s.colorblindMode === 'default' ||
      s.colorblindMode === 'deuteranopia' ||
      s.colorblindMode === 'protanopia' ||
      s.colorblindMode === 'tritanopia'
    ) {
      base.settings.colorblindMode = s.colorblindMode;
    }
    if (s.keybinds && typeof s.keybinds === 'object') {
      const kb = s.keybinds as Partial<Record<KeybindAction, unknown>>;
      for (const { action } of KEYBIND_LABELS) {
        const val = kb[action];
        if (typeof val === 'string' && /^(Key[A-Z]|Digit[0-9]|Tab|Space)$/.test(val)) {
          base.settings.keybinds[action] = val;
        }
      }
    }
    if (s.ngPlus && typeof s.ngPlus === 'object') {
      base.settings.ngPlus.oneLife = Boolean(s.ngPlus.oneLife) && base.hasCompletedOnce;
      base.settings.ngPlus.darknessDescent = Boolean(s.ngPlus.darknessDescent) && base.hasCompletedOnce;
      base.settings.ngPlus.glassCannon = Boolean(s.ngPlus.glassCannon) && base.hasCompletedOnce;
    }
  }

  return base;
}

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number | null {
  const def = UPGRADE_DEFS.find((d) => d.id === id);
  if (!def || currentLevel >= def.maxLevel || currentLevel < 0) return null;
  return def.costs[currentLevel] ?? null;
}

export function canAffordUpgrade(availableShards: number, id: UpgradeId, currentLevel: number): boolean {
  const cost = getUpgradeCost(id, currentLevel);
  return cost !== null && availableShards >= cost;
}

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDifference(a: number, b: number): number {
  return Math.abs(normalizeAngle(a - b));
}

export function getMirrorToleranceRad(difficulty: PuzzleDifficulty): number {
  if (difficulty === 'guided') return 0.34;
  if (difficulty === 'standard') return 0.22;
  return 0.13;
}

export function isMirrorAligned(yaw: number, targetYaw: number, difficulty: PuzzleDifficulty): boolean {
  return angleDifference(yaw, targetYaw) <= getMirrorToleranceRad(difficulty);
}

export function getCombatMultipliers(difficulty: CombatDifficulty, glassCannon: boolean) {
  const base =
    difficulty === 'explorer'
      ? { enemyHp: 0.72, enemyDmg: 0.55, focusGain: 1.35 }
      : difficulty === 'raider'
      ? { enemyHp: 1.0, enemyDmg: 1.0, focusGain: 1.0 }
      : { enemyHp: 1.35, enemyDmg: 1.45, focusGain: 0.85 };

  if (glassCannon) {
    return {
      enemyHp: base.enemyHp,
      enemyDmg: base.enemyDmg * 2.0,
      focusGain: base.focusGain * 2.0,
    };
  }
  return base;
}

export function computeDamage({
  baseDamage,
  isWeakpoint,
  focusActive,
  recoilUpgrade,
  bowUpgrade,
  isBow,
}: {
  baseDamage: number;
  isWeakpoint: boolean;
  focusActive: boolean;
  recoilUpgrade: number;
  bowUpgrade: number;
  isBow: boolean;
}): number {
  let dmg = baseDamage * (1 + recoilUpgrade * 0.12);
  if (isWeakpoint) {
    const critMult = (isBow ? 2.1 + bowUpgrade * 0.15 : 1.75) * (focusActive ? 1.25 : 1.0);
    dmg *= critMult;
  } else if (focusActive) {
    dmg *= 1.15;
  }
  return Math.round(dmg);
}

export function calculateFocusGain(action: 'dodge' | 'vault' | 'grapple_kick' | 'crit' | 'kill', upgradeLvl: number, mult: number): number {
  const base =
    action === 'dodge'
      ? 22
      : action === 'vault'
      ? 14
      : action === 'grapple_kick'
      ? 28
      : action === 'crit'
      ? 16
      : 20;
  return base * (1 + upgradeLvl * 0.2) * mult;
}

export function calculateMasteryMedal({
  clearTimeSec,
  relicsFound,
  damageTaken,
  maxFocusCombo,
  outcome,
}: {
  clearTimeSec: number;
  relicsFound: number;
  damageTaken: number;
  maxFocusCombo: number;
  outcome: 'victory' | 'defeat';
}): MasteryMedal {
  if (outcome !== 'victory') return 'none';
  if (clearTimeSec <= 300 && relicsFound >= 6 && damageTaken <= 40 && maxFocusCombo >= 5) {
    return 'obsidian';
  }
  if (clearTimeSec <= 420 && relicsFound >= 4 && damageTaken <= 95) {
    return 'gold';
  }
  if (clearTimeSec <= 600 && relicsFound >= 2) {
    return 'silver';
  }
  return 'bronze';
}

export function medalRank(medal: MasteryMedal): number {
  switch (medal) {
    case 'obsidian':
      return 4;
    case 'gold':
      return 3;
    case 'silver':
      return 2;
    case 'bronze':
      return 1;
    default:
      return 0;
  }
}

export function pointInsideAABB(p: Vec3Like, box: AABB, pad = 0): boolean {
  return (
    p.x >= box.minX - pad &&
    p.x <= box.maxX + pad &&
    p.y >= box.minY - pad &&
    p.y <= box.maxY + pad &&
    p.z >= box.minZ - pad &&
    p.z <= box.maxZ + pad
  );
}

export function resolveCylinderAABB(
  pos: Vec3Like,
  radius: number,
  height: number,
  box: AABB
): {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
  hitWall: boolean;
  hitCeiling: boolean;
  normalX: number;
  normalZ: number;
} {
  let x = pos.x;
  let y = pos.y;
  let z = pos.z;
  let grounded = false;
  let hitWall = false;
  let hitCeiling = false;
  let normalX = 0;
  let normalZ = 0;

  if (y + height <= box.minY || y >= box.maxY) {
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  // Step/stand on top if feet are near the upper surface
  const feetAboveTop = y - box.maxY;
  if (feetAboveTop >= -0.48 && feetAboveTop <= 0.12) {
    y = box.maxY;
    grounded = true;
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  // Ceiling collision when actor's head rises into the underside of an arch or overhang
  const headPenetration = y + height - box.minY;
  const horizPenetration = distSq > 1e-8 ? radius - Math.sqrt(distSq) : radius;
  if (y < box.minY && headPenetration > 0 && headPenetration <= 0.52 && (distSq <= 1e-8 || headPenetration < horizPenetration * 1.15)) {
    y = box.minY - height;
    hitCeiling = true;
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  // Push out horizontally
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    normalX = dx / dist;
    normalZ = dz / dist;
    x += normalX * push;
    z += normalZ * push;
    hitWall = true;
  } else {
    // Center is inside box; push out along shortest axis
    const dLeft = Math.abs(x - box.minX);
    const dRight = Math.abs(box.maxX - x);
    const dBack = Math.abs(z - box.minZ);
    const dFront = Math.abs(box.maxZ - z);
    const m = Math.min(dLeft, dRight, dBack, dFront);
    if (m === dLeft) {
      x = box.minX - radius;
      normalX = -1;
    } else if (m === dRight) {
      x = box.maxX + radius;
      normalX = 1;
    } else if (m === dBack) {
      z = box.minZ - radius;
      normalZ = -1;
    } else {
      z = box.maxZ + radius;
      normalZ = 1;
    }
    hitWall = true;
  }

  return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
}

export function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}

export function getZoneFromZ(z: number): ZoneId {
  if (z > -48) return 'zone1';
  if (z > -106) return 'zone2';
  return 'zone3';
}

/**
 * Pure 3D reflection helper: R = D - 2 * dot(D, N) * N (zero allocations).
 */
export function reflectDirection(
  dx: number,
  dy: number,
  dz: number,
  nx: number,
  ny: number,
  nz: number
): { x: number; y: number; z: number } {
  const dot = dx * nx + dy * ny + dz * nz;
  return {
    x: dx - 2 * dot * nx,
    y: dy - 2 * dot * ny,
    z: dz - 2 * dot * nz,
  };
}

/**
 * Closest hit distance along ray (origin + t * dir) against sphere, or null if missed.
 */
export function raySphereIntersect(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  maxDist: number
): number | null {
  const lx = cx - ox;
  const ly = cy - oy;
  const lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  if (tca < 0) return null;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  const r2 = radius * radius;
  if (d2 > r2) return null;
  const thc = Math.sqrt(r2 - d2);
  let t0 = tca - thc;
  if (t0 < 0.05) t0 = tca + thc;
  if (t0 < 0.05 || t0 > maxDist) return null;
  return t0;
}

/** Unified canyon breeze vector shared by vines, shrubs, pennants, hair, smoke, and dust sheets. */
export const WIND_DIR = { x: 0.78, z: -0.62 } as const;

export const BANDAGE_HEAL_AMOUNT = 45;
export const BANDAGE_DURATION_SEC = 1.2;
export const MAX_BANDAGES = 4;

/**
 * Computes stealth detection fill multiplier based on crouch posture, reed cover, and ambient light.
 */
export function computeStealthFillRate({
  distance,
  maxDetectRange,
  crouching,
  inCover,
  darkness,
}: {
  distance: number;
  maxDetectRange: number;
  crouching: boolean;
  inCover: boolean;
  darkness: boolean;
}): number {
  const safeRange = Math.max(1, maxDetectRange);
  const prox = Math.max(0.25, 1.5 - distance / safeRange);
  const postureMult = crouching ? 0.55 : 1.0;
  const coverMult = inCover ? 0.35 : 1.0;
  const lightMult = darkness ? 0.72 : 1.0;
  return Math.max(0.08, prox * postureMult * coverMult * lightMult);
}

/**
 * Determines Bronze Sentinel boss phase (1: 100-66%, 2: 66-33%, 3: <33%).
 */
export function getBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  if (maxHp <= 0) return 3;
  const pct = hp / maxHp;
  if (pct <= 0.33) return 3;
  if (pct <= 0.66) return 2;
  return 1;
}

/**
 * Pure check for whether a thermal steam vent cycle is erupting.
 */
export function isSteamVentActive(timeSec: number, periodSec: number, phaseOffset: number): boolean {
  const p = Math.max(1, periodSec);
  const phase = ((timeSec + phaseOffset) % p + p) % p;
  return phase >= p * 0.64;
}

/**
 * Pure check for whether a crumbling ledge is still walkable.
 */
export function isCrumblingLedgeSolid(state: 'solid' | 'shaking' | 'fallen'): boolean {
  return state !== 'fallen';
}

/**
 * Pure check for Core Overdrive Grapple Takedown availability (<10% HP while staggered).
 */
export function isBossFinisherReady(hp: number, maxHp: number, staggered: boolean): boolean {
  return staggered && maxHp > 0 && hp > 0 && hp / maxHp <= 0.1;
}

/**
 * Deterministic Mulberry32 PRNG for reproducible prop scatter, dust motes, and stone wear.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ZoneEnvConfig {
  zenith: number;
  horizon: number;
  ground: number;
  accentColor: number;
  accentIntensity: number;
  environmentIntensity: number;
}

/**
 * Per-zone procedural PMREM baking config so bronze, brass, and wet rock
 * reflect golden canyon sky in Zone 1, damp cyan-indigo cavern in Zone 2,
 * and dark obsidian vault with amber braziers in Zone 3.
 */
export function getZoneEnvConfig(zone: ZoneId): ZoneEnvConfig {
  if (zone === 'zone1') {
    return {
      zenith: 0x5292c8,
      horizon: 0xf2d1a0,
      ground: 0x9a6d44,
      accentColor: 0xffd59c,
      accentIntensity: 2.2,
      environmentIntensity: 0.92,
    };
  }
  if (zone === 'zone2') {
    return {
      zenith: 0x102838,
      horizon: 0x2c6c78,
      ground: 0x0d2128,
      accentColor: 0x4fd1c5,
      accentIntensity: 1.5,
      environmentIntensity: 0.72,
    };
  }
  return {
    zenith: 0x15100d,
    horizon: 0x3b271a,
    ground: 0x1d130b,
    accentColor: 0xffaa4c,
    accentIntensity: 1.9,
    environmentIntensity: 0.8,
  };
}

/**
 * Pure Foot IK clamping math: lowers pelvis slightly to keep both boots grounded on
 * stairs/curbs while capping maximum leg extension/compression to natural bounds.
 */
export function computeFootIkAdjustment(
  baseY: number,
  leftHitY: number | null,
  rightHitY: number | null,
  maxReach = 0.34
): { leftOffset: number; rightOffset: number; pelvisDrop: number } {
  const clampOff = (hitY: number | null): number => {
    if (hitY === null || !Number.isFinite(hitY)) return 0;
    const raw = hitY - baseY;
    return Math.max(-maxReach, Math.min(maxReach, raw));
  };
  const l = clampOff(leftHitY);
  const r = clampOff(rightHitY);
  const lowest = Math.min(l, r);
  const pelvisDrop = lowest < 0 ? Math.max(-maxReach * 0.65, lowest * 0.55) : 0;
  return {
    leftOffset: l - pelvisDrop,
    rightOffset: r - pelvisDrop,
    pelvisDrop,
  };
}

/**
 * Formats speedrun personal-best split delta (e.g. "-04.2s" ahead, "+01.8s" behind).
 */
export function formatSplitDelta(deltaSec: number | null): string {
  if (deltaSec === null || !Number.isFinite(deltaSec)) return '';
  const sign = deltaSec <= 0 ? '-' : '+';
  const abs = Math.abs(deltaSec);
  if (abs >= 60) {
    const mins = Math.floor(abs / 60);
    const secs = (abs % 60).toFixed(1).padStart(4, '0');
    return `${sign}${mins}:${secs}`;
  }
  return `${sign}${abs.toFixed(1).padStart(4, '0')}s`;
}

/**
 * Pure state machine step for crumbling canyon ledges.
 */
export function stepCrumblingLedgeState(
  state: 'solid' | 'shaking' | 'fallen',
  timer: number,
  playerStanding: boolean,
  dt: number
): { state: 'solid' | 'shaking' | 'fallen'; timer: number; justShook: boolean; justFell: boolean } {
  if (state === 'solid') {
    if (playerStanding) {
      return { state: 'shaking', timer: 1.15, justShook: true, justFell: false };
    }
    return { state: 'solid', timer: 0, justShook: false, justFell: false };
  }
  if (state === 'shaking') {
    const next = timer - dt;
    if (next <= 0) {
      return { state: 'fallen', timer: 0, justShook: false, justFell: true };
    }
    return { state: 'shaking', timer: next, justShook: false, justFell: false };
  }
  return { state: 'fallen', timer: 0, justShook: false, justFell: false };
}

/**
 * Pure state machine step for ancient bronze dart traps.
 */
export function stepDartTrapState(
  state: 'armed' | 'telegraph' | 'firing' | 'cooldown',
  timer: number,
  playerInTripzone: boolean,
  dt: number
): { state: 'armed' | 'telegraph' | 'firing' | 'cooldown'; timer: number; didFire: boolean } {
  if (state === 'armed') {
    if (playerInTripzone) {
      return { state: 'telegraph', timer: 0.65, didFire: false };
    }
    return { state: 'armed', timer: 0, didFire: false };
  }
  const next = timer - dt;
  if (state === 'telegraph' && next <= 0) {
    return { state: 'firing', timer: 0.25, didFire: true };
  }
  if (state === 'firing' && next <= 0) {
    return { state: 'cooldown', timer: 2.8, didFire: false };
  }
  if (state === 'cooldown' && next <= 0) {
    return { state: 'armed', timer: 0, didFire: false };
  }
  return { state, timer: Math.max(0, next), didFire: false };
}

/**
 * Guard validating procedural canvas texture dimensions (power-of-two friendly bounds).
 */
export function isValidTextureSize(size: number): boolean {
  return Number.isInteger(size) && size >= 64 && size <= 2048;
}

/**
 * Returns true for full-screen opaque or paused modal modes where continuous
 * 3D rendering behind the overlay wastes GPU/CPU cycles.
 */
export function isOpaqueModalMode(mode: string): boolean {
  return (
    mode === 'map' ||
    mode === 'paused' ||
    mode === 'settings' ||
    mode === 'relics' ||
    mode === 'campfire' ||
    mode === 'gameover'
  );
}

/**
 * Pure frame decision for the render loop: renders once upon entering an
 * opaque modal (or after resize/context restore), then skips per-frame renders
 * until leaving the modal, and clamps dt to prevent spikes on resume.
 */
export function computeModalFrameDecision(
  mode: string,
  modalNeedsRender: boolean,
  rawElapsedSec: number
): { shouldSimulate: boolean; shouldRender: boolean; nextModalNeedsRender: boolean; clampedDt: number } {
  const clampedDt = Math.max(0, Math.min(rawElapsedSec, 0.05));
  if (isOpaqueModalMode(mode)) {
    return {
      shouldSimulate: false,
      shouldRender: modalNeedsRender,
      nextModalNeedsRender: false,
      clampedDt,
    };
  }
  return {
    shouldSimulate: true,
    shouldRender: true,
    nextModalNeedsRender: false,
    clampedDt,
  };
}

/**
 * Returns whether the main menu should surface a CONTINUE action for a saved checkpoint.
 */
export function canContinueFromCheckpoint(save: {
  checkpoint?: unknown;
  settings: { ngPlus: { oneLife: boolean } };
}): boolean {
  return Boolean(save.checkpoint) && !save.settings.ngPlus.oneLife;
}
