import { TransformNode } from '@babylonjs/core';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'lift' | 'charge' | 'swing';

export interface CharacterRig {
  torso: TransformNode;
  head: TransformNode;
  leftArm: TransformNode;
  rightArm: TransformNode;
  leftLeg: TransformNode;
  rightLeg: TransformNode;
}

/**
 * Procedural humanoid animation controller for DesiPlay characters.
 * Smoothly blends between idle, walk, run, gilli tip-lift, swing charge, and swing follow-through.
 */
export class CharacterAnimator {
  private rig: CharacterRig;
  private time = 0;
  private actionTimer = 0;
  private actionDuration = 0;
  private activeAction: 'none' | 'lift' | 'swing' = 'none';
  private chargeRatio = 0;

  constructor(rig: CharacterRig) {
    this.rig = rig;
  }

  public triggerLift(): void {
    this.activeAction = 'lift';
    this.actionTimer = 0;
    this.actionDuration = 0.34;
  }

  public triggerSwing(): void {
    this.activeAction = 'swing';
    this.actionTimer = 0;
    this.actionDuration = 0.42;
  }

  public setChargeRatio(ratio: number): void {
    this.chargeRatio = Math.max(0, Math.min(1, ratio));
  }

  public getSwingProgress(): number {
    if (this.activeAction !== 'swing' || this.actionDuration <= 0) return -1;
    return Math.min(1, this.actionTimer / this.actionDuration);
  }

  public isSwinging(): boolean {
    return this.activeAction === 'swing';
  }

  public update(dt: number, moveSpeed: number, isRunning: boolean): CharacterAnimState {
    this.time += dt;

    if (this.activeAction !== 'none') {
      this.actionTimer += dt;
      if (this.actionTimer >= this.actionDuration) {
        this.activeAction = 'none';
      }
    }

    // Determine primary animation state
    let state: CharacterAnimState = 'idle';
    if (this.activeAction === 'swing') {
      state = 'swing';
    } else if (this.activeAction === 'lift') {
      state = 'lift';
    } else if (this.chargeRatio > 0.01) {
      state = 'charge';
    } else if (moveSpeed > 0.25) {
      state = isRunning ? 'run' : 'walk';
    }

    // Locomotion base (legs always animate when moving)
    if (moveSpeed > 0.25) {
      const freq = isRunning ? 12.5 : 7.8;
      const amp = isRunning ? 0.78 : 0.48;
      const cycle = Math.sin(this.time * freq);
      this.rig.leftLeg.rotation.x = cycle * amp;
      this.rig.rightLeg.rotation.x = -cycle * amp;
      this.rig.torso.position.y = 1.02 + Math.abs(Math.cos(this.time * freq)) * (isRunning ? 0.07 : 0.035);
      this.rig.torso.rotation.x = isRunning ? 0.14 : 0.05;
    } else {
      // Relaxed idle breathing
      const breathe = Math.sin(this.time * 2.4);
      this.rig.leftLeg.rotation.x *= 0.82;
      this.rig.rightLeg.rotation.x *= 0.82;
      this.rig.torso.position.y = 1.02 + breathe * 0.018;
      this.rig.torso.rotation.x *= 0.85;
    }

    // Upper body & danda arm animations
    if (state === 'swing') {
      const p = Math.min(1, this.actionTimer / this.actionDuration);
      // Fast whip from backswing (-1.35) through strike zone (+1.35)
      const ease = 1 - Math.pow(1 - p, 3);
      this.rig.torso.rotation.y = -0.95 + ease * 1.95;
      this.rig.rightArm.rotation.x = -1.25 + ease * 2.25;
      this.rig.rightArm.rotation.z = -0.45 + ease * 0.65;
      this.rig.rightArm.rotation.y = -0.6 + ease * 1.4;
      this.rig.leftArm.rotation.x = 0.4 - ease * 0.75;
      this.rig.leftArm.rotation.z = 0.25;
    } else if (state === 'lift') {
      const p = Math.min(1, this.actionTimer / this.actionDuration);
      // Quick downward tap then snappy upward flick
      const flick = p < 0.35 ? -0.45 * (p / 0.35) : -0.45 + ((p - 0.35) / 0.65) * 1.35;
      this.rig.torso.rotation.y = 0.2;
      this.rig.torso.rotation.x = 0.28 - flick * 0.25;
      this.rig.rightArm.rotation.x = 0.85 - flick * 1.25;
      this.rig.rightArm.rotation.z = -0.18;
      this.rig.rightArm.rotation.y = 0;
      this.rig.leftArm.rotation.x = 0.25;
      this.rig.leftArm.rotation.z = 0.2;
    } else if (state === 'charge') {
      // Coiled backswing stance proportional to charge power
      const c = this.chargeRatio;
      this.rig.torso.rotation.y = -0.35 - c * 0.72;
      this.rig.torso.rotation.x = 0.08 + c * 0.08;
      this.rig.rightArm.rotation.x = -0.5 - c * 0.95;
      this.rig.rightArm.rotation.z = -0.35 - c * 0.25;
      this.rig.rightArm.rotation.y = -0.3 - c * 0.4;
      this.rig.leftArm.rotation.x = 0.45 + c * 0.25;
      this.rig.leftArm.rotation.z = 0.25;
    } else if (state === 'walk' || state === 'run') {
      const freq = isRunning ? 12.5 : 7.8;
      const cycle = Math.sin(this.time * freq);
      this.rig.torso.rotation.y = cycle * 0.08;
      this.rig.leftArm.rotation.x = -cycle * (isRunning ? 0.65 : 0.42);
      this.rig.leftArm.rotation.z = 0.14;
      // Right arm holds the danda steadily while jogging
      this.rig.rightArm.rotation.x = 0.42 + cycle * 0.18;
      this.rig.rightArm.rotation.z = -0.16;
      this.rig.rightArm.rotation.y = 0;
    } else {
      // Idle stance holding danda ready
      const sway = Math.sin(this.time * 2.1);
      this.rig.torso.rotation.y *= 0.85;
      this.rig.leftArm.rotation.x = sway * 0.05;
      this.rig.leftArm.rotation.z = 0.12;
      this.rig.rightArm.rotation.x = 0.35 + sway * 0.04;
      this.rig.rightArm.rotation.z = -0.16;
      this.rig.rightArm.rotation.y = 0;
    }

    // Subtle head look stability
    this.rig.head.rotation.y = -this.rig.torso.rotation.y * 0.35;

    return state;
  }
}
