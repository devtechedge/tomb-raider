import * as THREE from 'three';
import type { GameMode, GameSettings, WeaponId } from '../types';

export interface InputActions {
  getMode: () => GameMode;
  getSettings: () => GameSettings;
  onStartNewGame: () => void;
  onEscape: () => void;
  onTogglePhotoMode: () => void;
  onPhotoYawDelta: (delta: number) => void;
  onLookDelta: (dx: number, dy: number, source: 'mouse' | 'touch' | 'gamepad') => void;
  onFirePress: () => void;
  onToggleFocus: () => void;
  onInteract: () => void;
  onShoulderSwap: () => void;
  onReload: () => void;
  onBandage: () => void;
  onDistraction: () => void;
  onScanner: () => void;
  onSwitchWeapon: (id: WeaponId) => void;
  onRequestPointerLock: () => void;
  onUnlockAudio: () => void;
  onUserGesture?: () => void;
  onOpenMap?: () => void;
  onPointerLockChange: (locked: boolean) => void;
}

export interface FrameInputState {
  moveX: number;
  moveZ: number;
  aiming: boolean;
  sprint: boolean;
  crouch: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dodgePressed: boolean;
  fireHeld: boolean;
}

/**
 * Unified keyboard, mouse, pointer lock, touch, and optional Gamepad API controller.
 * Supports toggle vs. hold accessibility modes for Aim, Crouch, and Sprint.
 */
export class InputController {
  public readonly keys = new Set<string>();
  public pointerLocked = false;
  public mouseDownLeft = false;
  public mouseDownRight = false;

  private readonly domElement: HTMLCanvasElement;
  private readonly actions: InputActions;

  private shiftDownAt = 0;
  private shiftIsHeld = false;
  private jumpQueued = false;
  private dodgeQueued = false;
  private virtualSprint = false;
  private aimToggled = false;
  private crouchToggled = false;
  private sprintToggled = false;

  // Gamepad edge tracking
  private prevGamepadButtons: boolean[] = [];

  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleMouseMoveBound: (e: MouseEvent) => void;
  private readonly handleMouseDownBound: (e: MouseEvent) => void;
  private readonly handleMouseUpBound: (e: MouseEvent) => void;
  private readonly handleContextMenuBound: (e: MouseEvent) => void;
  private readonly handlePointerLockChangeBound: () => void;
  private readonly handleBlurBound: () => void;
  private readonly handleVisibilityBound: () => void;

  constructor(domElement: HTMLCanvasElement, actions: InputActions) {
    this.domElement = domElement;
    this.actions = actions;

    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      if (this.actions.getMode() === 'playing') e.preventDefault();
    };
    this.handlePointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.domElement;
      this.actions.onPointerLockChange(this.pointerLocked);
    };
    this.handleBlurBound = () => this.clearTransient();
    this.handleVisibilityBound = () => {
      if (document.hidden) this.clearTransient();
    };

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    this.domElement.addEventListener('mousedown', this.handleMouseDownBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    this.domElement.addEventListener('contextmenu', this.handleContextMenuBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);
  }

  public clearTransient(): void {
    this.keys.clear();
    this.shiftIsHeld = false;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.virtualSprint = false;
    this.aimToggled = false;
    this.crouchToggled = false;
    this.sprintToggled = false;
    this.jumpQueued = false;
    this.dodgeQueued = false;
  }

  public exitPointerLockIfNeeded(): void {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }
  }

  public queueJump(): void {
    this.jumpQueued = true;
  }

  public queueDodge(): void {
    this.dodgeQueued = true;
  }

  public toggleTouchCrouch(): void {
    this.crouchToggled = !this.crouchToggled;
  }

  public isAiming(): boolean {
    const mode = this.actions.getSettings().aimMode;
    if (mode === 'toggle') return this.aimToggled;
    return this.mouseDownRight || this.keys.has('KeyZ');
  }

  public isCrouching(): boolean {
    const mode = this.actions.getSettings().crouchMode;
    if (mode === 'toggle') return this.crouchToggled;
    return this.keys.has('KeyC') || this.crouchToggled;
  }

  public touchMove(dx: number, dz: number): void {
    this.keys.delete('KeyW');
    this.keys.delete('KeyS');
    this.keys.delete('KeyA');
    this.keys.delete('KeyD');
    if (dz > 0.22) this.keys.add('KeyW');
    if (dz < -0.22) this.keys.add('KeyS');
    if (dx < -0.22) this.keys.add('KeyA');
    if (dx > 0.22) this.keys.add('KeyD');
    this.virtualSprint = dz > 0.82 && Math.hypot(dx, dz) > 0.85;
  }

  public consumeFrameInput(dt: number): FrameInputState {
    let moveX =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    let moveZ =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

    let gamepadAim = false;
    let gamepadFire = false;
    let gamepadSprint = false;

    // Optional Gamepad API polling (silently ignored when unavailable)
    const gp = this.getActiveGamepad();
    if (gp && this.actions.getMode() === 'playing') {
      const deadzone = 0.16;
      const lx = Math.abs(gp.axes[0] ?? 0) > deadzone ? gp.axes[0] : 0;
      const ly = Math.abs(gp.axes[1] ?? 0) > deadzone ? gp.axes[1] : 0;
      const rx = Math.abs(gp.axes[2] ?? 0) > deadzone ? gp.axes[2] : 0;
      const ry = Math.abs(gp.axes[3] ?? 0) > deadzone ? gp.axes[3] : 0;
      if (Math.hypot(lx, ly) > 0.16) {
        moveX = THREE.MathUtils.clamp(moveX + lx, -1, 1);
        moveZ = THREE.MathUtils.clamp(moveZ - ly, -1, 1);
      }
      if (rx !== 0 || ry !== 0) {
        this.actions.onLookDelta(rx * dt * 260, ry * dt * 190, 'gamepad');
      }
      gamepadAim = (gp.buttons[6]?.value ?? 0) > 0.35;
      gamepadFire = (gp.buttons[7]?.value ?? 0) > 0.35;
      gamepadSprint = Boolean(gp.buttons[10]?.pressed);

      const justPressed = (idx: number) => {
        const down = Boolean(gp.buttons[idx]?.pressed);
        const was = this.prevGamepadButtons[idx] ?? false;
        return down && !was;
      };
      if (justPressed(0)) {
        if (this.isAiming() || gamepadAim) this.dodgeQueued = true;
        else this.jumpQueued = true;
      }
      if (justPressed(1)) this.dodgeQueued = true;
      if (justPressed(2)) this.actions.onReload();
      if (justPressed(3)) this.actions.onInteract();
      if (justPressed(4)) this.actions.onScanner();
      if (justPressed(5)) this.actions.onToggleFocus();
      if (justPressed(9)) this.actions.onEscape();
      if (justPressed(11)) this.crouchToggled = !this.crouchToggled;
      if (justPressed(12)) this.actions.onSwitchWeapon('pistols');
      if (justPressed(13)) this.actions.onSwitchWeapon('bow');
      if (justPressed(14)) this.actions.onSwitchWeapon('scattergun');

      for (let i = 0; i < gp.buttons.length; i++) {
        this.prevGamepadButtons[i] = Boolean(gp.buttons[i]?.pressed);
      }
    }

    const aiming = this.isAiming() || gamepadAim;
    const settings = this.actions.getSettings();
    const holdSprint =
      this.virtualSprint ||
      gamepadSprint ||
      (this.shiftIsHeld && performance.now() - this.shiftDownAt >= 180);
    const sprint =
      (settings.sprintMode === 'toggle' ? this.sprintToggled || this.virtualSprint : holdSprint) &&
      !aiming;
    if (sprint && Math.hypot(moveX, moveZ) < 0.05 && settings.sprintMode === 'toggle') {
      this.sprintToggled = false;
    }

    const crouch = this.isCrouching();
    const jumpPressed = this.jumpQueued;
    const dodgePressed = this.dodgeQueued;
    this.jumpQueued = false;
    this.dodgeQueued = false;

    return {
      moveX,
      moveZ,
      aiming,
      sprint,
      crouch,
      jumpPressed,
      jumpHeld: this.keys.has('Space') || Boolean(gp?.buttons[0]?.pressed),
      dodgePressed,
      fireHeld: this.mouseDownLeft || gamepadFire,
    };
  }

  private getActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        if (pads[i]?.connected) return pads[i];
      }
    } catch {
      return null;
    }
    return null;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (
      e.code === 'Tab' ||
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'AltLeft' ||
      e.code === 'AltRight'
    ) {
      e.preventDefault();
    }

    const mode = this.actions.getMode();
    if (mode === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.actions.onStartNewGame();
      }
      return;
    }

    if (e.code === 'Escape') {
      this.actions.onEscape();
      return;
    }

    if (e.code === 'KeyP' && !e.repeat) {
      if (mode === 'playing' || mode === 'photo') {
        this.actions.onTogglePhotoMode();
      }
      return;
    }

    if (mode === 'photo') {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.actions.onPhotoYawDelta(-0.1);
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.actions.onPhotoYawDelta(0.1);
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      if (mode === 'playing' || mode === 'map') {
        this.actions.onOpenMap?.();
      }
      return;
    }

    if (mode !== 'playing') return;

    this.actions.onUserGesture?.();
    this.actions.onUnlockAudio();
    const isFresh = !this.keys.has(e.code);
    this.keys.add(e.code);

    if (!isFresh) return;

    const settings = this.actions.getSettings();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.shiftDownAt = performance.now();
      this.shiftIsHeld = true;
      if (settings.sprintMode === 'toggle') {
        this.sprintToggled = !this.sprintToggled;
      }
    } else if (e.code === 'AltLeft' || e.code === 'AltRight') {
      this.dodgeQueued = true;
    } else if (e.code === 'KeyZ' && settings.aimMode === 'toggle') {
      this.aimToggled = !this.aimToggled;
    } else if (e.code === 'KeyC' && settings.crouchMode === 'toggle') {
      this.crouchToggled = !this.crouchToggled;
    } else if (e.code === 'Space') {
      if (this.isAiming()) {
        this.dodgeQueued = true;
      } else {
        this.jumpQueued = true;
      }
    }
    const kb = settings.keybinds;
    if (e.code === kb.interact) this.actions.onInteract();
    if (e.code === kb.shoulderSwap) this.actions.onShoulderSwap();
    if (e.code === kb.reload) this.actions.onReload();
    if (e.code === kb.focus) this.actions.onToggleFocus();
    if (e.code === kb.bandage) this.actions.onBandage();
    if (e.code === kb.distraction) this.actions.onDistraction();
    if (e.code === 'Tab' || e.code === kb.scanner) this.actions.onScanner();
    if (e.code === 'Digit1') this.actions.onSwitchWeapon('pistols');
    if (e.code === 'Digit2') this.actions.onSwitchWeapon('bow');
    if (e.code === 'Digit3') this.actions.onSwitchWeapon('scattergun');
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      const heldMs = performance.now() - this.shiftDownAt;
      this.shiftIsHeld = false;
      const settings = this.actions.getSettings();
      // Short Shift tap (< 180ms) in hold mode triggers dodge roll cleanly without conflicting with Sprint hold
      if (settings.sprintMode === 'hold' && heldMs < 180 && this.actions.getMode() === 'playing') {
        this.dodgeQueued = true;
      }
    }
  }

  private onMouseMove(e: MouseEvent): void {
    const mode = this.actions.getMode();
    if (mode !== 'playing' && mode !== 'photo') return;
    if (!this.pointerLocked && !this.mouseDownRight && !this.mouseDownLeft) return;
    if (mode === 'photo') {
      const sens = 0.0024 * this.actions.getSettings().mouseSensitivity;
      this.actions.onPhotoYawDelta(-e.movementX * sens);
      return;
    }
    this.actions.onLookDelta(e.movementX, e.movementY, 'mouse');
  }

  private onMouseDown(e: MouseEvent): void {
    this.actions.onUserGesture?.();
    if (this.actions.getMode() !== 'playing') return;
    this.actions.onUnlockAudio();
    if (!this.pointerLocked) {
      this.actions.onRequestPointerLock();
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.actions.onFirePress();
    } else if (e.button === 2) {
      if (this.actions.getSettings().aimMode === 'toggle') {
        this.aimToggled = !this.aimToggled;
      } else {
        this.mouseDownRight = true;
      }
    } else if (e.button === 1) {
      e.preventDefault();
      this.actions.onToggleFocus();
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    this.domElement.removeEventListener('mousedown', this.handleMouseDownBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenuBound);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
  }
}
