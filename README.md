# VESPERA: The Sunken Astrolabe

A third-person 3D action-adventure game built with **Next.js 15**, **React 19**, **TypeScript**, and **Three.js 0.188** featuring 100% procedural PBR textures, procedural Web Audio synthesis, and zero external 3D or audio assets.

Play as **Dr. Nadia Reyes**, equipped with the **Kinetix-IV** magnetic piton grapple and the **Ocular Pulse** archaeological scanner, across three interconnected zones leading to the Bronze Sentinel and the Crown of Vespera.

---

## Controls

| Action | Desktop | Touch / Mobile |
|---|---|---|
| Move | `W A S D` / Arrow Keys | Left Virtual Thumbstick |
| Camera Look | Mouse (Pointer Lock) or Drag | Right-side Drag |
| Jump / Ledge Mantle / Apex Boost | `Space` | Jump Button |
| Sprint | Hold `Shift` (≥ 180ms) | Push Stick Full Forward |
| Dodge Roll / Backflip | Tap `Shift`, `Alt`, or `Space` while aiming | Dodge Button |
| Crouch / Stealth | `C` | — |
| Aim | Hold Right Mouse or `Z` (toggleable in Settings) | — |
| Fire | Left Mouse | Fire Button |
| Weapons | `1` Pistols · `2` Recurve Bow · `3` Scattergun | Weapon Strip |
| Reload | `R` | Reload Button |
| Interact / Grapple / Takedown | `E` | Interact Button |
| Ocular Pulse Scanner | `Tab` / `V` | Scan Button |
| Focus Slow-Mo | `F` or Middle Mouse | Focus Button |
| Field Bandage | `H` | — |
| Distraction Pebble | `G` | — |
| Shoulder Swap | `Q` | — |
| Zone Map / Fast Travel | `M` | HUD Button |
| Photo Mode | `P` | HUD Button |
| Pause / Close Modal | `Esc` | HUD Button |

---

## Zones

1. **The Sun-Bleached Sluice (Outer Basalt Canyon):** Canyon traversal, reed stealth cover, counterweight pressure plates, glowing floor circuit channels, and hydraulic gate lever.
2. **Hall of Mirrors & Cistern (Subterranean Aquifer):** Flooded cistern basin, drain sluice wheel, swinging pendulums, dart strips, thermal steam vents, and a 3-mirror optical beam chain.
3. **The Sunken Astrolabe (Celestial Core Vault):** Concentric astrolabe ring alignment, destructible cover pillars, energy tethers linking rings to the 3-phase **Bronze Sentinel**, dorsal grapple stagger, Core Overdrive finisher, and the Crown of Vespera.

---

## Architecture

- `src/game/core/GameEngine.ts`: Coordinator running a fixed-timestep simulation (`FIXED_DT = 1/60`), opaque-modal render throttling, checkpoint recovery, GPU context loss recovery, and throttled `HudSnapshot` emission.
- `src/game/core/CheckpointManager.ts` & `CinematicDirector.ts`: Checkpoint persistence/campfire discovery state and skippable puzzle payoff camera beats.
- `src/game/core/ZoneMapProjection.ts`: Pure world-to-SVG projection, fog-of-war grid state, and heading cone math powering `ZoneMapModal.tsx`.
- `src/game/core/InputController.ts`: Unified keyboard, pointer lock, mouse, touch, optional Gamepad API, and toggle-vs-hold input handling.
- `src/game/core/PostFXPipeline.ts`: `EffectComposer`, `UnrealBloomPass`, custom grading shader (Focus slow-mo, low-HP pulse, reduced motion/aberration, Photo Mode filters), and quality tier scaling (`Auto` / `Low` / `Medium` / `High`).
- `src/game/core/ParticlePool.ts`: Pooled instanced sparks, dust bursts, brass pistol casings, scattergun hulls, and wet boot footprints (zero per-frame heap allocations).
- `src/game/core/AtmosphereDirector.ts`: Smooth zone lighting/fog/sky dome/exposure transitions, underwater fog tinting, sun shadow texel snapping, foliage/bird/lizard/mist life, and campfire smoke/embers.
- `src/game/core/Physics.ts` & `rules.ts`: Spatial hash grid physics, axis-parallel slab raycasts, swept cylinder-vs-AABB resolution with ceiling response, stealth math, combat damage curves, and versioned save sanitization.
- `src/game/rendering/`: Procedural `TextureFactory`, `WorldBuilder`, `CharacterRig`, and `world/` (`GeometryBatcher`, `WorldProps`, `SluiceBuilder`, `CisternBuilder`, `AstrolabeBuilder`, `WorldMaterials`).
- `src/game/systems/`: `TraversalSystem`, `CombatSystem`, `PuzzleSystem`, `ScannerSystem`, `HazardSystem`, `VfxManager`, `EnemyAI`, and `ai/` (`Archetypes`, `SentinelBoss`).
- `src/game/audio/SoundEngine.ts`: Procedural spatial Web Audio with 4-state bar-synced adaptive music stems, bus ducking, enclosure reverb transitions, and accessibility caption emission.

---

## Scripts

```bash
npm run dev     # Start Next.js dev server (port 3000)
npm test        # Run pure logic unit tests via tsx + node:test
npm run lint    # ESLint validation
npm run build   # Strict TypeScript + Next.js production build
```

---

## Difficulty, Accessibility & New Game+

- **Combat Difficulty:** `Explorer` · `Raider` · `Apex`
- **Puzzle Difficulty:** `Guided` · `Standard` · `Purist`
- **Graphics Quality:** `Auto` · `Low` · `Medium` · `High` (automatically migrates legacy `ultra`/`balanced`/`performance` saves)
- **Accessibility:** Hold vs. Toggle Aim/Crouch/Sprint, Base FOV slider, Reduced Camera Shake/Motion, Audio Cue Captions banner, and High-Contrast Scanner highlights.
- **New Game+ Modifiers** (unlocked after completing the run once): `One-Life Ironman`, `Darkness Descent`, and `Glass Cannon`.

---

## Dependency Notes

Game runtime packages actively imported by the application: `next`, `react`, `react-dom`, `three`, `lucide-react`, `clsx`, `tailwind-merge`, `autoprefixer`, and `postcss`. Both `next` and `eslint-config-next` are pinned to `15.5.31` with a single flat `eslint.config.mjs` (legacy `.eslintrc.json` removed). `motion` remains listed in `next.config.ts` `transpilePackages` and is intentionally left untouched to avoid breaking the host build environment. Template helpers `hooks/use-mobile.ts` and `lib/utils.ts` are retained as unused starter scaffolding.
