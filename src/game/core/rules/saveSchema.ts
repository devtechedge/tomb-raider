import type {
  ChallengeShrineId,
  CheckpointState,
  GameSettings,
  GraphicsQuality,
  KeybindAction,
  MasteryMedal,
  OutfitPatina,
  SaveData,
  ScarfFinishId,
  UpgradeLevels,
  ZoneId,
} from '../../types';
import { CHRONICLE_RELICS, ORRERY_SHARDS, UPGRADE_DEFS } from './catalog';
import { DEFAULT_KEYBINDS, KEYBIND_LABELS } from './constants';

export function normalizeGraphicsQuality(raw: unknown): GraphicsQuality {
  if (raw === 'auto' || raw === 'low' || raw === 'medium' || raw === 'high') {
    return raw;
  }
  if (raw === 'ultra') return 'high';
  if (raw === 'balanced') return 'medium';
  if (raw === 'performance') return 'low';
  return 'auto';
}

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
    version: 5,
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
    patina: 'classic',
    scarfFinish: 'crimson',
    shrineBadges: [],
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
  const rings =
    Array.isArray(c.zone3RingsAligned) && c.zone3RingsAligned.length === 3
      ? ([
          Boolean(c.zone3RingsAligned[0]),
          Boolean(c.zone3RingsAligned[1]),
          Boolean(c.zone3RingsAligned[2]),
        ] as [boolean, boolean, boolean])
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

  const patinas: OutfitPatina[] = ['classic', 'slate', 'obsidian'];
  base.patina = patinas.includes(r.patina as OutfitPatina) ? (r.patina as OutfitPatina) : 'classic';

  const validBadges: ChallengeShrineId[] = ['canyon_gale', 'cistern_current'];
  base.shrineBadges = Array.isArray(r.shrineBadges)
    ? Array.from(
        new Set(
          r.shrineBadges.filter((id): id is ChallengeShrineId =>
            validBadges.includes(id as ChallengeShrineId)
          )
        )
      )
    : [];

  const validScarves: ScarfFinishId[] = ['crimson', 'gilded', 'cerulean'];
  const requestedScarf = validScarves.includes(r.scarfFinish as ScarfFinishId)
    ? (r.scarfFinish as ScarfFinishId)
    : 'crimson';
  base.scarfFinish =
    requestedScarf === 'gilded' && !base.shrineBadges.includes('canyon_gale')
      ? 'crimson'
      : requestedScarf === 'cerulean' && !base.shrineBadges.includes('cistern_current')
      ? 'crimson'
      : requestedScarf;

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

export function canContinueFromCheckpoint(save: {
  checkpoint?: unknown;
  settings: { ngPlus: { oneLife: boolean } };
}): boolean {
  return Boolean(save.checkpoint) && !save.settings.ngPlus.oneLife;
}
