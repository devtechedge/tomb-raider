import type {
  ChronicleRelicDef,
  EnemyKind,
  OrreryShardDef,
  UpgradeDefinition,
  UpgradeId,
} from '../../types';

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

export interface EnemyDossierEntry {
  kind: EnemyKind;
  title: string;
  threat: 'Low' | 'Moderate' | 'High' | 'Apex';
  weakness: string;
  notes: string;
}

export const ENEMY_DOSSIER: EnemyDossierEntry[] = [
  {
    kind: 'scout',
    title: 'Charter Scout',
    threat: 'Low',
    weakness: 'Headshots & Stealth Takedowns',
    notes: 'Patrols outer canyon checkpoints and radios nearby squads on alert.',
  },
  {
    kind: 'sniper',
    title: 'Ridge Marksman',
    threat: 'Moderate',
    weakness: 'Recurve Bow & Cover Timing',
    notes: 'Telegraphs long-range shots with an amber scope glint before firing.',
  },
  {
    kind: 'breacher',
    title: 'Vanguard Breacher',
    threat: 'High',
    weakness: 'Scattergun, EMP Arrows & Flanks',
    notes: 'Ballistic shield blocks frontal light rounds. Shatter stance with EMP or blast shells.',
  },
  {
    kind: 'wolf',
    title: 'Canyon Jackal',
    threat: 'Moderate',
    weakness: 'Fire Arrows & Dodge Counters',
    notes: 'Fast subterranean pack hunter. Pitch-fire arrows scatter them with burn damage.',
  },
  {
    kind: 'sentinel',
    title: 'The Bronze Sentinel',
    threat: 'Apex',
    weakness: 'Dorsal Grapple, EMP & Pillars',
    notes: 'Ancient vault guardian. Bait charges into cover pillars, crack knee/shoulder armor, and overload exposed vents.',
  },
];

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number | null {
  const def = UPGRADE_DEFS.find((d) => d.id === id);
  if (!def || currentLevel >= def.maxLevel || currentLevel < 0) return null;
  return def.costs[currentLevel] ?? null;
}

export function canAffordUpgrade(availableShards: number, id: UpgradeId, currentLevel: number): boolean {
  const cost = getUpgradeCost(id, currentLevel);
  return cost !== null && availableShards >= cost;
}
