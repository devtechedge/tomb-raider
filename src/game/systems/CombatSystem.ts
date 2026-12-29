import { calculateFocusGain, computeDamage, WEAPON_DEFS } from '../core/rules';
import type { UpgradeLevels, WeaponId, WeaponRuntime } from '../types';

const DRAW_DURATION = 0.28;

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

  public weapons: Record<WeaponId, WeaponRuntime> = this.createInitialWeapons();

  public onReloadComplete?: (weapon: WeaponId) => void;
  public onEmptyClick?: (weapon: WeaponId) => void;
  public onWeaponSwap?: (weapon: WeaponId) => void;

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
    this.drawTimer = 0;
    this.alternatingBarrel = 0;
  }

  public refillAll(): void {
    this.weapons.pistols.reserve = Math.max(this.weapons.pistols.reserve, 180);
    this.weapons.bow.reserve = Math.max(this.weapons.bow.reserve, 24);
    this.weapons.scattergun.reserve = Math.max(this.weapons.scattergun.reserve, 30);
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

  public switchWeapon(id: WeaponId): void {
    if (!this.weapons[id].unlocked || this.activeWeapon === id) return;
    // Cancel active reload cleanly on weapon switch
    const cur = this.weapons[this.activeWeapon];
    if (cur.reloading) {
      cur.reloading = false;
      cur.reloadTimer = 0;
    }
    this.activeWeapon = id;
    this.drawTimer = DRAW_DURATION;
    this.onWeaponSwap?.(id);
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
    upgrades: UpgradeLevels
  ): {
    fired: boolean;
    weapon: WeaponId;
    pellets: number;
    spread: number;
    range: number;
    stagger: number;
    barrelIndex: 0 | 1;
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
      };
    }

    w.ammo -= 1;
    const drawFactor = this.activeWeapon === 'bow' ? 1 - upgrades.bowDrawSpeed * 0.16 : 1;
    w.fireCooldown = def.fireRate * drawFactor;

    const barrelIndex = this.alternatingBarrel;
    if (this.activeWeapon === 'pistols') {
      this.alternatingBarrel = this.alternatingBarrel === 0 ? 1 : 0;
    }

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
      barrelIndex,
    };
  }

  public computeShotDamage(
    weapon: WeaponId,
    isWeakpoint: boolean,
    upgrades: UpgradeLevels
  ): number {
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
    this.drawTimer = Math.max(0, this.drawTimer - realDt);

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
      const speedMult = this.activeWeapon === 'bow' ? 1 + upgrades.bowDrawSpeed * 0.18 : 1;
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
