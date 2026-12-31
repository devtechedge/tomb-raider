import type * as THREE from 'three';
import type { PhysicsWorld } from '../../core/Physics';
import type {
  CampfireSpot,
  CounterweightBlockDef,
  CrumblingLedgeDef,
  DartTrapDef,
  DestructiblePillarDef,
  GrappleAnchor,
  LeverSwitch,
  MirrorContraption,
  PendulumTrapDef,
  PressurePlate,
  ShootableShortcutDef,
  SteamVentDef,
} from '../../types';
import type { ProceduralTextureSet } from '../TextureFactory';

export interface WorldRefs {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
  grappleAnchors: GrappleAnchor[];
  grappleMeshes: Map<string, THREE.Object3D>;
  mirrors: MirrorContraption[];
  mirrorMeshes: Map<string, THREE.Group>;
  mirrorBeams: THREE.Mesh[];
  plates: PressurePlate[];
  plateMeshes: Map<string, THREE.Mesh>;
  levers: LeverSwitch[];
  leverMeshes: Map<string, THREE.Group>;
  campfires: CampfireSpot[];
  campfireLights: THREE.PointLight[];
  campfireOrigins: { x: number; y: number; z: number }[];
  smokeOrigins: { x: number; y: number; z: number; scale: number }[];
  flameMeshes: THREE.Object3D[];
  relicMeshes: Map<string, THREE.Group>;
  shardMeshes: Map<string, THREE.Group>;
  gate1Mesh: THREE.Group;
  gate2Mesh: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMat: THREE.ShaderMaterial;
  astrolabeRings: THREE.Mesh[];
  godRays: THREE.Mesh[];
  godRayMats: THREE.ShaderMaterial[];
  pennants: THREE.Mesh[];
  foliageGroups: THREE.Group[];
  braziers: THREE.PointLight[];
  birds: THREE.Group[];
  dustPoints: THREE.Points;
  crownAltar: THREE.Group;
  crownBeam: THREE.Mesh;
  coverPillars: THREE.Mesh[];
  destructiblePillars: DestructiblePillarDef[];
  crumblingLedges: CrumblingLedgeDef[];
  crumblingMeshes: Map<string, THREE.Mesh>;
  pendulums: PendulumTrapDef[];
  pendulumMeshes: Map<string, THREE.Group>;
  dartTraps: DartTrapDef[];
  dartMeshes: Map<string, THREE.Mesh>;
  steamVents: SteamVentDef[];
  steamVentMeshes: Map<string, THREE.Mesh[]>;
  counterweightBlocks: CounterweightBlockDef[];
  counterweightMeshes: Map<string, THREE.Mesh>;
  buoyantRaft: THREE.Group;
  buoyantRaftColliderIndex: number;
  reedCoverSpots: { x: number; z: number; radius: number }[];
  dustSheets: THREE.Mesh[];
  heatShimmers: THREE.Mesh[];
  lizards: THREE.Group[];
  sunBeamCore: THREE.Mesh;
  zone1CircuitMats: THREE.MeshStandardMaterial[];
  ambientLanterns: THREE.Group[];
  underfloorGears: THREE.Mesh[];
  sentinelTethers: THREE.Mesh[];
  shortcuts: ShootableShortcutDef[];
  shortcutMeshes: Map<string, { platform: THREE.Mesh; rope: THREE.Mesh; knot: THREE.Mesh }>;
  scannableMeshes: { id: string; obj: THREE.Object3D; baseEmissive: number }[];
  flameShaderMat?: THREE.ShaderMaterial | null;
  foliageWindUniforms?: { uTime: { value: number } }[];
  zone2Batches?: THREE.Object3D[];
  zone3Batches?: THREE.Object3D[];
  dispose: () => void;
}

export interface WorldMaterialLibrary {
  basaltMat: THREE.MeshStandardMaterial;
  sandstoneMat: THREE.MeshStandardMaterial;
  travertineMat: THREE.MeshStandardMaterial;
  flutedMat: THREE.MeshStandardMaterial;
  mossyMat: THREE.MeshStandardMaterial;
  verdigrisMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  timberMat: THREE.MeshStandardMaterial;
  fabricMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  clayMat: THREE.MeshStandardMaterial;
  scrubMat: THREE.MeshStandardMaterial;
  vineMat: THREE.MeshStandardMaterial;
  inscriptionMat: THREE.MeshStandardMaterial;
  pennantMat: THREE.MeshStandardMaterial;
  flameMat: THREE.MeshBasicMaterial;
  grappleGlowMat: THREE.MeshStandardMaterial;
}

export interface WorldBuildState {
  group: THREE.Group;
  physics: PhysicsWorld;
  textures: ProceduralTextureSet;
  isSoftwareGl: boolean;
  mats: WorldMaterialLibrary;
  grappleAnchors: GrappleAnchor[];
  grappleMeshes: Map<string, THREE.Object3D>;
  mirrors: MirrorContraption[];
  mirrorMeshes: Map<string, THREE.Group>;
  mirrorBeams: THREE.Mesh[];
  plates: PressurePlate[];
  plateMeshes: Map<string, THREE.Mesh>;
  levers: LeverSwitch[];
  leverMeshes: Map<string, THREE.Group>;
  campfires: CampfireSpot[];
  campfireLights: THREE.PointLight[];
  campfireOrigins: { x: number; y: number; z: number }[];
  smokeOrigins: { x: number; y: number; z: number; scale: number }[];
  flameMeshes: THREE.Object3D[];
  relicMeshes: Map<string, THREE.Group>;
  shardMeshes: Map<string, THREE.Group>;
  godRays: THREE.Mesh[];
  godRayMats: THREE.ShaderMaterial[];
  pennants: THREE.Mesh[];
  foliageGroups: THREE.Group[];
  braziers: THREE.PointLight[];
  birds: THREE.Group[];
  astrolabeRings: THREE.Mesh[];
  coverPillars: THREE.Mesh[];
  destructiblePillars: DestructiblePillarDef[];
  crumblingLedges: CrumblingLedgeDef[];
  crumblingMeshes: Map<string, THREE.Mesh>;
  pendulums: PendulumTrapDef[];
  pendulumMeshes: Map<string, THREE.Group>;
  dartTraps: DartTrapDef[];
  dartMeshes: Map<string, THREE.Mesh>;
  steamVents: SteamVentDef[];
  steamVentMeshes: Map<string, THREE.Mesh[]>;
  counterweightBlocks: CounterweightBlockDef[];
  counterweightMeshes: Map<string, THREE.Mesh>;
  reedCoverSpots: { x: number; z: number; radius: number }[];
  dustSheets: THREE.Mesh[];
  heatShimmers: THREE.Mesh[];
  lizards: THREE.Group[];
  zone1CircuitMats: THREE.MeshStandardMaterial[];
  ambientLanterns: THREE.Group[];
  underfloorGears: THREE.Mesh[];
  sentinelTethers: THREE.Mesh[];
  scannableMeshes: WorldRefs['scannableMeshes'];
}

export * from './SkyAndAtmosphereProps';
export * from './ArchAndStructureProps';
export * from './CampAndTrapProps';
