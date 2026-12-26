export interface InputCallbacks {
  onLift?: () => void;
  onInteract?: () => void;
  onReset?: () => void;
  onPause?: () => void;
  onSwingChargeStart?: () => void;
  onSwingRelease?: () => void;
  onCameraDelta?: (dx: number, dy: number) => void;
  onCameraZoom?: (delta: number) => void;
}

export class InputManager {
  private keys = new Set<string>();
  private canvas: HTMLCanvasElement;
  private callbacks: InputCallbacks;
  private isPointerLocked = false;
  private isRightDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private isChargingSwing = false;
  private enabled = true;

  // Mobile virtual joystick state (-1..1)
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualRunning = false;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: (e: MouseEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundWheel: (e: WheelEvent) => void;
  private boundContextMenu: (e: MouseEvent) => void;
  private boundPointerLockChange: () => void;
  private boundBlur: () => void;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundMouseUp = this.handleMouseUp.bind(this);
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundWheel = this.handleWheel.bind(this);
    this.boundContextMenu = (e: MouseEvent) => e.preventDefault();
    this.boundPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
    };
    this.boundBlur = () => {
      this.keys.clear();
      this.isRightDragging = false;
      if (this.isChargingSwing) {
        this.isChargingSwing = false;
        this.callbacks.onSwingRelease?.();
      }
    };

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.canvas.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    this.canvas.addEventListener('wheel', this.boundWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.boundContextMenu);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    window.addEventListener('blur', this.boundBlur);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.isRightDragging = false;
      if (this.isChargingSwing) {
        this.isChargingSwing = false;
      }
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
    }
  }

  public setVirtualMove(x: number, y: number, running = false): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
    this.virtualRunning = running;
  }

  public triggerMobileCameraDelta(dx: number, dy: number): void {
    if (!this.enabled) return;
    this.callbacks.onCameraDelta?.(dx, dy);
  }

  public triggerMobileLift(): void {
    if (!this.enabled) return;
    this.callbacks.onLift?.();
  }

  public triggerMobileInteract(): void {
    if (!this.enabled) return;
    this.callbacks.onInteract?.();
  }

  public triggerMobileReset(): void {
    if (!this.enabled) return;
    this.callbacks.onReset?.();
  }

  public triggerMobileSwingStart(): void {
    if (!this.enabled || this.isChargingSwing) return;
    this.isChargingSwing = true;
    this.callbacks.onSwingChargeStart?.();
  }

  public triggerMobileSwingRelease(): void {
    if (!this.enabled || !this.isChargingSwing) return;
    this.isChargingSwing = false;
    this.callbacks.onSwingRelease?.();
  }

  public getMoveVector(): { x: number; z: number; isRunning: boolean } {
    if (!this.enabled) {
      return { x: 0, z: 0, isRunning: false };
    }

    let x = this.virtualMoveX;
    let z = this.virtualMoveY;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }

    const isRunning =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.virtualRunning ||
      len > 0.85 && (Math.abs(this.virtualMoveX) > 0.01 || Math.abs(this.virtualMoveY) > 0.01);

    return { x, z, isRunning };
  }

  public getIsChargingSwing(): boolean {
    return this.isChargingSwing;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape') {
      this.callbacks.onPause?.();
      return;
    }

    if (!this.enabled) return;

    // Ignore if user is typing in an input
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (!this.keys.has(e.code)) {
      if (e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onLift?.();
      } else if (e.code === 'KeyE') {
        this.callbacks.onInteract?.();
      } else if (e.code === 'KeyR') {
        this.callbacks.onReset?.();
      }
    }

    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.enabled) return;

    if (e.button === 0) {
      // Left mouse button: charge swing
      this.isChargingSwing = true;
      this.callbacks.onSwingChargeStart?.();
    } else if (e.button === 2) {
      // Right mouse button: drag camera smoothly
      this.isRightDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0 && this.isChargingSwing) {
      this.isChargingSwing = false;
      if (this.enabled) {
        this.callbacks.onSwingRelease?.();
      }
    } else if (e.button === 2) {
      this.isRightDragging = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.enabled) return;

    if (this.isPointerLocked) {
      this.callbacks.onCameraDelta?.(e.movementX, e.movementY);
    } else if (this.isRightDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.callbacks.onCameraDelta?.(dx, dy);
    } else if (e.buttons === 0 && document.activeElement === this.canvas) {
      // Also allow gentle pointer-move rotation when user clicked canvas without dragging
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    this.callbacks.onCameraZoom?.(e.deltaY > 0 ? 1 : -1);
  }

  public requestPointerLock(): void {
    if (this.canvas.requestPointerLock) {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Pointer lock may fail without user gesture
      }
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.canvas.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    this.canvas.removeEventListener('wheel', this.boundWheel);
    this.canvas.removeEventListener('contextmenu', this.boundContextMenu);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    window.removeEventListener('blur', this.boundBlur);
  }
}
