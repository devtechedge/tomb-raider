import { calculateFocusGain, computeDamage, WEAPON_DEFS } from '../core/rules';
import type { UpgradeLevels, WeaponId, WeaponRuntime } from '../types';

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

  public weapons: Record<WeaponId, WeaponRuntime> = this.createInitialWeapons();

  private createInitialWeapons(): Record<WeaponId, WeaponRuntime> {
    return {
      pistols: {
        id: 'pistols',
        ammo: WEAPON_DEFS.pistols.magSize,
        reserve: 180,
        reloading: false,
        reloadTimer: 0,
        fireCooldown: 0,
        unlocked: true,
      },
      bow: {
        id: 'bow',
        ammo: WEAPON_DEFS.bow.magSize,
        reserve: 24,
        reloading: false,
        reloadTimer: 0,
        fireCooldown: 0,
        unlocked: true,
      },
      scattergun: {
        id: 'scattergun',
        ammo: WEAPON_DEFS.scattergun.magSize,
        reserve: 30,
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
  }

  public switchWeapon(id: WeaponId): void {
    if (!this.weapons[id].unlocked) return;
    this.activeWeapon = id;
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
    if (w.reloading || w.ammo >= def.magSize || w.reserve <= 0) return false;
    w.reloading = true;
    w.reloadTimer = def.reloadTime;
    return true;
  }

  public tryFire(upgrades: UpgradeLevels): { fired: boolean; weapon: WeaponId; pellets: number; spread: number; range: number; stagger: number } {
    const w = this.weapons[this.activeWeapon];
    const def = WEAPON_DEFS[this.activeWeapon];
    if (w.reloading || w.fireCooldown > 0) {
      return { fired: false, weapon: this.activeWeapon, pellets: 0, spread: 0, range: 0, stagger: 0 };
    }
    if (w.ammo <= 0) {
      this.startReload();
      return { fired: false, weapon: this.activeWeapon, pellets: 0, spread: 0, range: 0, stagger: 0 };
    }

    w.ammo -= 1;
    const drawFactor = this.activeWeapon === 'bow' ? 1 - upgrades.bowDrawSpeed * 0.16 : 1;
    w.fireCooldown = def.fireRate * drawFactor;

    if (w.ammo === 0 && w.reserve > 0) {
      this.startReload();
    }

    const spread = def.spread * Math.max(0.3, 1 - upgrades.recoilControl * 0.22);
    return {
      fired: true,
      weapon: this.activeWeapon,
      pellets: def.pellets,
      spread,
      range: def.range,
      stagger: def.stagger,
    };
  }

  public computeShotDamage(weapon: WeaponId, isWeakpoint: boolean, upgrades: UpgradeLevels): number {
    return computeDamage({
      baseDamage: WEAPON_DEFS[weapon].damage,
      isWeakpoint,
      focusActive: this.focusActive,
      recoilUpgrade: upgrades.recoilControl,
      bowUpgrade: upgrades.bowDrawSpeed,
      isBow: weapon === 'bow',
    });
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

  public update(realDt: number, upgrades: UpgradeLevels): void {
    this.maxFocus = 100 * (1 + upgrades.focusDuration * 0.25);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - realDt);
    this.critMarkerTimer = Math.max(0, this.critMarkerTimer - realDt);
    this.hitstopTimer = Math.max(0, this.hitstopTimer - realDt);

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
      // Gentle baseline trickle
      this.focus = Math.min(this.maxFocus, this.focus + realDt * 2.2);
    }

    // Update weapon cooldowns & reloads
    for (const id of Object.keys(this.weapons) as WeaponId[]) {
      const w = this.weapons[id];
      const def = WEAPON_DEFS[id];
      w.fireCooldown = Math.max(0, w.fireCooldown - realDt);
      if (w.reloading) {
        const speedMult = id === 'bow' ? 1 + upgrades.bowDrawSpeed * 0.18 : 1;
        w.reloadTimer -= realDt * speedMult;
        if (w.reloadTimer <= 0) {
          w.reloading = false;
          const needed = def.magSize - w.ammo;
          const loaded = Math.min(needed, w.reserve);
          w.ammo += loaded;
          w.reserve -= loaded;
        }
      }
    }
  }
}
