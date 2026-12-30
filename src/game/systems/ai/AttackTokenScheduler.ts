import type { EnemyKind } from '../../types';

/**
 * Coordinates simultaneous enemy lunges and shots so combat stays intense and fair.
 * Caps total concurrent attacks, melee lunges, and ranged volleys independently.
 */
export class AttackTokenScheduler {
  private totalActive = 0;
  private meleeActive = 0;
  private rangedActive = 0;

  constructor(
    private readonly maxTotal = 2,
    private readonly maxMelee = 1,
    private readonly maxRanged = 2
  ) {}

  public reset(): void {
    this.totalActive = 0;
    this.meleeActive = 0;
    this.rangedActive = 0;
  }

  public registerActive(kind: EnemyKind): void {
    this.totalActive++;
    if (this.isMelee(kind)) this.meleeActive++;
    else this.rangedActive++;
  }

  public canAcquire(kind: EnemyKind): boolean {
    if (kind === 'sentinel') return true;
    if (this.totalActive >= this.maxTotal) return false;
    if (this.isMelee(kind)) return this.meleeActive < this.maxMelee;
    return this.rangedActive < this.maxRanged;
  }

  public acquire(kind: EnemyKind): void {
    this.registerActive(kind);
  }

  public getTotalActive(): number {
    return this.totalActive;
  }

  private isMelee(kind: EnemyKind): boolean {
    return kind === 'wolf' || kind === 'breacher';
  }
}
