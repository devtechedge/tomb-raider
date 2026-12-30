import {
  BANDAGE_DURATION_SEC,
  calculateFocusGain,
  computeDamage,
  getBowDrawMultiplier,
  getBowReloadSpeedMultiplier,
  MAX_BANDAGES,
  WEAPON_DEFS,
} from '../core/rules';
import type { UpgradeLevels, WeaponId, WeaponRuntime } from '../types';

const DRAW_DURATION = 0.28;
const DISTRACTION_COOLDOWN = 4.5;

export class CombatSystem {
  public activeWeapon: WeaponId = 'pistols';
  public focus = 55;
  public maxFocus = 100;
  public focusActive = false;
  public focusCombo = 0;
  public maxFocusCombo = 0;
  public comboDecayTimer = 0;
  public hitMarkerTimer = 0;
  public critMarkerTimer = 0;
  public hitstopTimer = 0;
  public drawTimer = 0;
  public alternatingBarrel: 0 | 1 = 0;

  // Resource tension: Field Bandages (H) + Distraction Pebble (G)
  public bandages = 3;
  public readonly maxBandages = MAX_BANDAGES;
  public bandageTimer = 0;
  public distractionCooldown = 0;
  public bowCharge = 0;
  public lastShotPerfectDraw = false;

  public weapons: Record<WeaponId, WeaponRuntime> = this.createInitialWeapons();

  public onReloadComplete?: (weapon: WeaponId) => void;
  public onEmptyClick?: (weapon: WeaponId) => void;
  public onWeaponSwap?: (weapon: WeaponId) => void;
  public onBandageComplete?: () => void;

  private createInitialWeapons(): Record<WeaponId, WeaponRuntime> {
    return {
      pistols: {
        id: 'pistols',
        ammo: WEAPON_DEFS.pistols.magSize,
        reserve: 90,
        reloading: false,
        reloadTimer: 0,
        fireCooldown: 0,
        unlocked: true,
      },
      bow: {
        id: 'bow',
        ammo: WEAPON_DEFS.bow.magSize,
        reserve: 14,
        reloading: false,
        reloadTimer: 0,
        fireCooldown: 0,
        unlocked: true,
      },
      scattergun: {
        id: 'scattergun',
        ammo: WEAPON_DEFS.scattergun.magSize,
        reserve: 16,
        reloading: false,
        reloadTimer: 0,
        fireCooldown: 0,
        unlocked: true,
      },
    };
  }

  public reset(upgrades: UpgradeLevels): void {
    this.weapons = this.createInitialWeapons();
    this.activeWeapon = 'pistols';
    this.maxFocus = 100 * (1 + upgrades.focusDuration * 0.25);
    this.focus = Math.min(this.maxFocus, 60);
    this.focusActive = false;
    this.focusCombo = 0;
    this.maxFocusCombo = 0;
    this.comboDecayTimer = 0;
    this.hitMarkerTimer = 0;
    this.critMarkerTimer = 0;
    this.hitstopTimer = 0;
    this.drawTimer = 0;
    this.alternatingBarrel = 0;
    this.bandages = 3;
    this.bandageTimer = 0;
    this.distractionCooldown = 0;
    this.bowCharge = 0;
    this.lastShotPerfectDraw = false;
  }

  public refillAll(): void {
    this.weapons.pistols.reserve = Math.max(this.weapons.pistols.reserve, 90);
    this.weapons.bow.reserve = Math.max(this.weapons.bow.reserve, 14);
    this.weapons.scattergun.reserve = Math.max(this.weapons.scattergun.reserve, 16);
    this.bandages = this.maxBandages;
    this.bandageTimer = 0;
    for (const id of Object.keys(this.weapons) as WeaponId[]) {
      const w = this.weapons[id];
      const def = WEAPON_DEFS[id];
      w.ammo = def.magSize;
      w.reloading = false;
      w.reloadTimer = 0;
    }
  }

  public addAmmoPickup(weapon: WeaponId, amount: number): void {
    this.weapons[weapon].reserve += amount;
  }

  public addBandage(amount = 1): boolean {
    if (this.bandages >= this.maxBandages) return false;
    this.bandages = Math.min(this.maxBandages, this.bandages + amount);
    return true;
  }

  public startBandage(currentHp: number, maxHp: number): boolean {
    if (this.bandageTimer > 0 || this.bandages <= 0 || currentHp >= maxHp || currentHp <= 0) {
      return false;
    }
    this.bandageTimer = BANDAGE_DURATION_SEC;
    return true;
  }

  public cancelBandage(): void {
    this.bandageTimer = 0;
  }

  public getBandageProgress(): number {
    if (this.bandageTimer <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - this.bandageTimer / BANDAGE_DURATION_SEC));
  }

  public triggerDistraction(): boolean {
    if (this.distractionCooldown > 0) return false;
    this.distractionCooldown = DISTRACTION_COOLDOWN;
    return true;
  }

  public getDistractionCooldownPct(): number {
    if (this.distractionCooldown <= 0) return 1;
    return Math.max(0, Math.min(1, 1 - this.distractionCooldown / DISTRACTION_COOLDOWN));
  }

  public switchWeapon(id: WeaponId): void {
    if (!this.weapons[id].unlocked || this.activeWeapon === id) return;
    // Cancel active reload cleanly on weapon switch
    const cur = this.weapons[this.activeWeapon];
    if (cur.reloading) {
      cur.reloading = false;
      cur.reloadTimer = 0;
    }
    this.bandageTimer = 0;
    this.bowCharge = 0;
    this.lastShotPerfectDraw = false;
    this.activeWeapon = id;
    this.drawTimer = DRAW_DURATION;
    this.onWeaponSwap?.(id);
  }

  /** Golden perfect-draw sweet spot for the recurve bow (0.72–0.92). */
  public isBowPerfectDraw(): boolean {
    return this.activeWeapon === 'bow' && this.bowCharge >= 0.72 && this.bowCharge <= 0.92;
  }

  /** Awards Focus burst + restores a small amount of HP on a Grapple-Strike / Finisher. */
  public applyFinisherBonus(upgradeLvl: number, diffMult: number, currentHp: number, maxHp: number): number {
    this.addFocus('grapple_kick', upgradeLvl, diffMult);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.068);
    this.critMarkerTimer = 0.34;
    return Math.min(maxHp, currentHp + 12);
  }

  public getReloadProgress(): number {
    const w = this.weapons[this.activeWeapon];
    if (!w.reloading) return 0;
    const def = WEAPON_DEFS[this.activeWeapon];
    return Math.max(0, Math.min(1, 1 - w.reloadTimer / def.reloadTime));
  }

  public toggleFocus(): boolean {
    if (this.focusActive) {
      this.focusActive = false;
      return false;
    }
    if (this.focus >= 20) {
      this.focusActive = true;
      return true;
    }
    return false;
  }

  public addFocus(
    action: 'dodge' | 'vault' | 'grapple_kick' | 'crit' | 'kill',
    upgradeLvl: number,
    diffMult: number
  ): void {
    const gain = calculateFocusGain(action, upgradeLvl, diffMult);
    this.focus = Math.min(this.maxFocus, this.focus + gain);
    if (action === 'crit' || action === 'kill' || action === 'grapple_kick') {
      this.focusCombo++;
      this.maxFocusCombo = Math.max(this.maxFocusCombo, this.focusCombo);
      this.comboDecayTimer = 4.5;
    }
  }

  public startReload(): boolean {
    const w = this.weapons[this.activeWeapon];
    const def = WEAPON_DEFS[this.activeWeapon];
    if (w.reloading || w.ammo >= def.magSize || w.reserve <= 0 || this.drawTimer > 0) {
      return false;
    }
    w.reloading = true;
    w.reloadTimer = def.reloadTime;
    return true;
  }

  public tryFire(
    upgrades: UpgradeLevels,
    aiming = false
  ): {
    fired: boolean;
    weapon: WeaponId;
    pellets: number;
    spread: number;
    range: number;
    stagger: number;
    barrelIndex: 0 | 1;
    perfectDraw: boolean;
    shieldStaggerMult: number;
  } {
    const w = this.weapons[this.activeWeapon];
    const def = WEAPON_DEFS[this.activeWeapon];
    if (w.reloading || w.fireCooldown > 0 || this.drawTimer > 0) {
      return {
        fired: false,
        weapon: this.activeWeapon,
        pellets: 0,
        spread: 0,
        range: 0,
        stagger: 0,
        barrelIndex: this.alternatingBarrel,
        perfectDraw: false,
        shieldStaggerMult: 1,
      };
    }
    if (w.ammo <= 0) {
      if (w.reserve > 0) {
        this.startReload();
      } else {
        this.onEmptyClick?.(this.activeWeapon);
        w.fireCooldown = 0.25;
      }
      return {
        fired: false,
        weapon: this.activeWeapon,
        pellets: 0,
        spread: 0,
        range: 0,
        stagger: 0,
        barrelIndex: this.alternatingBarrel,
        perfectDraw: false,
        shieldStaggerMult: 1,
      };
    }

    const perfectDraw = this.isBowPerfectDraw();
    this.lastShotPerfectDraw = perfectDraw;
    this.bowCharge = 0;

    w.ammo -= 1;
    const drawFactor = this.activeWeapon === 'bow' ? getBowDrawMultiplier(upgrades.bowDrawSpeed) : 1;
    w.fireCooldown = def.fireRate * drawFactor;

    const barrelIndex = this.alternatingBarrel;
    if (this.activeWeapon === 'pistols') {
      this.alternatingBarrel = this.alternatingBarrel === 0 ? 1 : 0;
    }

    if (w.ammo === 0 && w.reserve > 0) {
      this.startReload();
    }

    // Weapon rhythm tuning:
    // - Pistols tighten sharply when aimed (burst precision vs hip-fire spray)
    // - Bow perfect-draw delivers zero spread and bonus stagger/pierce
    // - Scattergun carries a 1.65x Breacher shield stagger multiplier
    const baseSpread = def.spread * Math.max(0.3, 1 - upgrades.recoilControl * 0.22);
    const spread =
      this.activeWeapon === 'pistols'
        ? baseSpread * (aiming ? 0.55 : 1.38)
        : this.activeWeapon === 'bow' && perfectDraw
        ? 0
        : baseSpread;
    const shieldStaggerMult = this.activeWeapon === 'scattergun' ? 1.65 : perfectDraw ? 1.35 : 1.0;

    return {
      fired: true,
      weapon: this.activeWeapon,
      pellets: def.pellets,
      spread,
      range: def.range,
      stagger: def.stagger * (perfectDraw ? 1.45 : 1.0),
      barrelIndex,
      perfectDraw,
      shieldStaggerMult,
    };
  }

  public computeShotDamage(
    weapon: WeaponId,
    isWeakpoint: boolean,
    upgrades: UpgradeLevels,
    perfectDraw = false
  ): number {
    const base = computeDamage({
      baseDamage: WEAPON_DEFS[weapon].damage,
      isWeakpoint,
      focusActive: this.focusActive,
      recoilUpgrade: upgrades.recoilControl,
      bowUpgrade: upgrades.bowDrawSpeed,
      isBow: weapon === 'bow',
    });
    return perfectDraw && weapon === 'bow' ? Math.round(base * 1.45) : base;
  }

  public triggerHitFeedback(crit: boolean, heavyKill: boolean): void {
    this.hitMarkerTimer = 0.16;
    if (crit) {
      this.critMarkerTimer = 0.28;
      this.hitstopTimer = heavyKill ? 0.055 : 0.032;
    } else if (heavyKill) {
      this.hitstopTimer = 0.048;
    }
  }

  public update(realDt: number, upgrades: UpgradeLevels, aiming = false): void {
    this.maxFocus = 100 * (1 + upgrades.focusDuration * 0.25);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - realDt);
    this.critMarkerTimer = Math.max(0, this.critMarkerTimer - realDt);
    this.hitstopTimer = Math.max(0, this.hitstopTimer - realDt);
    this.drawTimer = Math.max(0, this.drawTimer - realDt);
    this.distractionCooldown = Math.max(0, this.distractionCooldown - realDt);

    // Charge recurve bow draw smoothly while aiming
    const bowReady = this.activeWeapon === 'bow' && !this.weapons.bow.reloading && this.weapons.bow.ammo > 0;
    if (bowReady && aiming) {
      const rate = 0.85 * (1 + upgrades.bowDrawSpeed * 0.14);
      this.bowCharge = Math.min(1, this.bowCharge + realDt * rate);
    } else {
      this.bowCharge = Math.max(0, this.bowCharge - realDt * 2.8);
    }

    if (this.bandageTimer > 0) {
      this.bandageTimer -= realDt;
      if (this.bandageTimer <= 0) {
        this.bandageTimer = 0;
        if (this.bandages > 0) {
          this.bandages--;
          this.onBandageComplete?.();
        }
      }
    }

    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= realDt;
      if (this.comboDecayTimer <= 0) {
        this.focusCombo = 0;
      }
    }

    if (this.focusActive) {
      this.focus -= realDt * 22;
      if (this.focus <= 0) {
        this.focus = 0;
        this.focusActive = false;
      }
    } else {
      this.focus = Math.min(this.maxFocus, this.focus + realDt * 2.2);
    }

    // Tick cooldowns for all weapons, reload timer ONLY for active weapon
    for (const id of Object.keys(this.weapons) as WeaponId[]) {
      const w = this.weapons[id];
      w.fireCooldown = Math.max(0, w.fireCooldown - realDt);
    }

    const active = this.weapons[this.activeWeapon];
    if (active.reloading) {
      const def = WEAPON_DEFS[this.activeWeapon];
      const speedMult = this.activeWeapon === 'bow' ? getBowReloadSpeedMultiplier(upgrades.bowDrawSpeed) : 1;
      active.reloadTimer -= realDt * speedMult;
      if (active.reloadTimer <= 0) {
        active.reloading = false;
        active.reloadTimer = 0;
        const needed = def.magSize - active.ammo;
        const loaded = Math.min(needed, active.reserve);
        active.ammo += loaded;
        active.reserve -= loaded;
        this.onReloadComplete?.(this.activeWeapon);
      }
    }
  }
}
