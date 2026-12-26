import {
  Scene,
  TransformNode,
  MeshBuilder,
  StandardMaterial,
  DynamicTexture,
  Color3,
  Vector3,
  ShadowGenerator,
  Mesh,
} from '@babylonjs/core';
import { DandaEntity } from './DandaEntity';
import { CharacterAnimator, CharacterAnimState } from '../animations/CharacterAnimator';
import { GILLI_DANDA_PHYSICS_CONFIG } from '../config/physicsConfig';

export interface PlayerAppearance {
  kurtaColor: Color3;
  accentColor: Color3;
  label?: string;
}

export class PlayerCharacter {
  public readonly root: TransformNode;
  public readonly danda: DandaEntity;
  public readonly animator: CharacterAnimator;
  private readonly meshes: Mesh[] = [];

  private position: Vector3;
  private yaw = 0;
  private moveSpeed = 0;
  private isRunning = false;
  private animState: CharacterAnimState = 'idle';

  // Remote interpolation targets (for multiplayer second player)
  private targetPos: Vector3 | null = null;
  private targetYaw: number | null = null;

  private readonly walkSpeed = 4.8;
  private readonly runSpeed = 8.4;

  constructor(
    scene: Scene,
    name: string,
    appearance: PlayerAppearance,
    shadowGenerator?: ShadowGenerator | null
  ) {
    this.root = new TransformNode(`${name}_root`, scene);
    this.position = new Vector3(
      GILLI_DANDA_PHYSICS_CONFIG.playerSpawn.x,
      0,
      GILLI_DANDA_PHYSICS_CONFIG.playerSpawn.z
    );
    this.root.position.copyFrom(this.position);

    // Materials
    const skinMat = new StandardMaterial(`${name}_skin`, scene);
    skinMat.diffuseColor = new Color3(0.76, 0.54, 0.37);
    skinMat.specularColor = new Color3(0.12, 0.1, 0.08);

    const kurtaMat = new StandardMaterial(`${name}_kurta`, scene);
    kurtaMat.diffuseColor = appearance.kurtaColor;
    kurtaMat.specularColor = new Color3(0.1, 0.1, 0.1);

    const accentMat = new StandardMaterial(`${name}_accent`, scene);
    accentMat.diffuseColor = appearance.accentColor;
    accentMat.specularColor = Color3.Black();

    const pantMat = new StandardMaterial(`${name}_pant`, scene);
    pantMat.diffuseColor = new Color3(0.94, 0.91, 0.84); // cream cotton pyjama/dhoti
    pantMat.specularColor = Color3.Black();

    const hairMat = new StandardMaterial(`${name}_hair`, scene);
    hairMat.diffuseColor = new Color3(0.1, 0.08, 0.07);

    const shoeMat = new StandardMaterial(`${name}_shoe`, scene);
    shoeMat.diffuseColor = new Color3(0.36, 0.21, 0.11);

    // --- Torso (Kurta tunic) ---
    const torsoNode = new TransformNode(`${name}_torsoNode`, scene);
    torsoNode.parent = this.root;
    torsoNode.position = new Vector3(0, 1.02, 0);

    const torsoMesh = MeshBuilder.CreateBox(
      `${name}_torso`,
      { width: 0.52, height: 0.66, depth: 0.3 },
      scene
    );
    torsoMesh.parent = torsoNode;
    torsoMesh.position.y = 0.12;
    torsoMesh.material = kurtaMat;
    this.meshes.push(torsoMesh);

    // Traditional Nehru-collar / waistcoat trim
    const trim = MeshBuilder.CreateBox(
      `${name}_trim`,
      { width: 0.12, height: 0.44, depth: 0.32 },
      scene
    );
    trim.parent = torsoNode;
    trim.position.y = 0.22;
    trim.material = accentMat;
    this.meshes.push(trim);

    // --- Head ---
    const headNode = new TransformNode(`${name}_headNode`, scene);
    headNode.parent = torsoNode;
    headNode.position = new Vector3(0, 0.52, 0);

    const headMesh = MeshBuilder.CreateSphere(
      `${name}_head`,
      { diameter: 0.36, segments: 12 },
      scene
    );
    headMesh.parent = headNode;
    headMesh.position.y = 0.15;
    headMesh.material = skinMat;
    this.meshes.push(headMesh);

    // Hair cap
    const hair = MeshBuilder.CreateSphere(
      `${name}_hairCap`,
      { diameter: 0.38, segments: 10 },
      scene
    );
    hair.parent = headNode;
    hair.position = new Vector3(0, 0.2, -0.02);
    hair.scaling = new Vector3(1.0, 0.72, 1.02);
    hair.material = hairMat;
    this.meshes.push(hair);

    // Festive headband
    const headband = MeshBuilder.CreateCylinder(
      `${name}_headband`,
      { diameter: 0.375, height: 0.055, tessellation: 14 },
      scene
    );
    headband.parent = headNode;
    headband.position.y = 0.21;
    headband.material = accentMat;
    this.meshes.push(headband);

    // Eyes
    const eyeMat = new StandardMaterial(`${name}_eyeMat`, scene);
    eyeMat.diffuseColor = new Color3(0.08, 0.07, 0.07);
    [-0.065, 0.065].forEach((ex, i) => {
      const eye = MeshBuilder.CreateSphere(`${name}_eye_${i}`, { diameter: 0.045, segments: 6 }, scene);
      eye.parent = headNode;
      eye.position = new Vector3(ex, 0.16, 0.155);
      eye.material = eyeMat;
      this.meshes.push(eye);
    });

    // --- Arms ---
    const createArm = (side: -1 | 1, label: string) => {
      const armPivot = new TransformNode(`${name}_${label}Pivot`, scene);
      armPivot.parent = torsoNode;
      armPivot.position = new Vector3(side * 0.34, 0.38, 0);

      const sleeve = MeshBuilder.CreateCylinder(
        `${name}_${label}Sleeve`,
        { diameter: 0.16, height: 0.34, tessellation: 10 },
        scene
      );
      sleeve.parent = armPivot;
      sleeve.position.y = -0.15;
      sleeve.material = kurtaMat;
      this.meshes.push(sleeve);

      const forearm = MeshBuilder.CreateCylinder(
        `${name}_${label}Forearm`,
        { diameter: 0.13, height: 0.28, tessellation: 10 },
        scene
      );
      forearm.parent = armPivot;
      forearm.position.y = -0.42;
      forearm.material = skinMat;
      this.meshes.push(forearm);

      const hand = new TransformNode(`${name}_${label}Hand`, scene);
      hand.parent = armPivot;
      hand.position = new Vector3(0, -0.56, 0);

      return { pivot: armPivot, hand };
    };

    const leftArm = createArm(-1, 'leftArm');
    const rightArm = createArm(1, 'rightArm');

    // --- Legs ---
    const createLeg = (side: -1 | 1, label: string) => {
      const legPivot = new TransformNode(`${name}_${label}Pivot`, scene);
      legPivot.parent = this.root;
      legPivot.position = new Vector3(side * 0.15, 0.8, 0);

      const legMesh = MeshBuilder.CreateCylinder(
        `${name}_${label}Mesh`,
        { diameterTop: 0.19, diameterBottom: 0.15, height: 0.72, tessellation: 10 },
        scene
      );
      legMesh.parent = legPivot;
      legMesh.position.y = -0.36;
      legMesh.material = pantMat;
      this.meshes.push(legMesh);

      const shoe = MeshBuilder.CreateBox(
        `${name}_${label}Shoe`,
        { width: 0.16, height: 0.1, depth: 0.26 },
        scene
      );
      shoe.parent = legPivot;
      shoe.position = new Vector3(0, -0.75, 0.04);
      shoe.material = shoeMat;
      this.meshes.push(shoe);

      return legPivot;
    };

    const leftLeg = createLeg(-1, 'leftLeg');
    const rightLeg = createLeg(1, 'rightLeg');

    // Attach physical Danda to right hand
    this.danda = new DandaEntity(scene, `${name}_danda`);
    this.danda.attachTo(rightArm.hand);
    this.meshes.push(this.danda.mesh);

    // Optional floating player name badge (used in multiplayer)
    if (appearance.label) {
      const badge = MeshBuilder.CreatePlane(`${name}_badge`, { width: 1.5, height: 0.38 }, scene);
      badge.parent = this.root;
      badge.position = new Vector3(0, 2.28, 0);
      badge.billboardMode = Mesh.BILLBOARDMODE_ALL;

      const tex = new DynamicTexture(`${name}_badgeTex`, { width: 256, height: 64 }, scene, false);
      const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
      ctx.fillStyle = 'rgba(20, 14, 10, 0.78)';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = '#FF8A2B';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 60);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(appearance.label.slice(0, 14), 128, 34);
      tex.update();

      const badgeMat = new StandardMaterial(`${name}_badgeMat`, scene);
      badgeMat.diffuseTexture = tex;
      badgeMat.emissiveTexture = tex;
      badgeMat.disableLighting = true;
      badge.material = badgeMat;
      this.meshes.push(badge);
    }

    // Cast shadows
    if (shadowGenerator) {
      this.meshes.forEach((m) => shadowGenerator.addShadowCaster(m, true));
    }

    this.animator = new CharacterAnimator({
      torso: torsoNode,
      head: headNode,
      leftArm: leftArm.pivot,
      rightArm: rightArm.pivot,
      leftLeg,
      rightLeg,
    });
  }

  public addShadowCasters(shadowGenerator: ShadowGenerator | null): void {
    if (!shadowGenerator) return;
    this.meshes.forEach((m) => {
      if (!m.isDisposed()) shadowGenerator.addShadowCaster(m, true);
    });
  }

  public moveLocal(
    dt: number,
    moveInputX: number,
    moveInputZ: number,
    isRunning: boolean,
    camForwardXZ: Vector3,
    camRightXZ: Vector3
  ): void {
    const moveDir = camForwardXZ.scale(moveInputZ).add(camRightXZ.scale(moveInputX));
    moveDir.y = 0;
    const len = moveDir.length();

    if (len > 0.05) {
      moveDir.scaleInPlace(1 / len);
      const speed = isRunning ? this.runSpeed : this.walkSpeed;
      this.moveSpeed = speed * Math.min(1, len);
      this.isRunning = isRunning;

      this.position.x += moveDir.x * this.moveSpeed * dt;
      this.position.z += moveDir.z * this.moveSpeed * dt;

      // Clamp inside maidan fence boundaries
      const b = GILLI_DANDA_PHYSICS_CONFIG.fieldBounds;
      this.position.x = Math.max(b.minX + 1.0, Math.min(b.maxX - 1.0, this.position.x));
      this.position.z = Math.max(b.minZ + 1.0, Math.min(b.maxZ - 1.0, this.position.z));

      // Smooth yaw turn toward movement direction
      const desiredYaw = Math.atan2(moveDir.x, moveDir.z);
      this.yaw = lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * 11));
    } else {
      this.moveSpeed = 0;
      this.isRunning = false;
    }

    this.root.position.copyFrom(this.position);
    this.root.rotation.y = this.yaw;
    this.animState = this.animator.update(dt, this.moveSpeed, this.isRunning);
  }

  public facePoint(point: Vector3): void {
    const dx = point.x - this.position.x;
    const dz = point.z - this.position.z;
    if (dx * dx + dz * dz > 0.001) {
      this.yaw = Math.atan2(dx, dz);
      this.root.rotation.y = this.yaw;
    }
  }

  public setPositionAndYaw(pos: Vector3, yaw: number): void {
    this.position.copyFrom(pos);
    this.yaw = yaw;
    this.root.position.copyFrom(this.position);
    this.root.rotation.y = this.yaw;
  }

  /**
   * Remote multiplayer interpolation setter.
   */
  public setRemoteState(
    x: number,
    y: number,
    z: number,
    yaw: number,
    animState: string
  ): void {
    this.targetPos = new Vector3(x, y, z);
    this.targetYaw = yaw;
    if (animState === 'lift' && this.animState !== 'lift') {
      this.animator.triggerLift();
    } else if (animState === 'swing' && this.animState !== 'swing') {
      this.animator.triggerSwing();
    } else if (animState === 'charge') {
      this.animator.setChargeRatio(0.65);
    } else {
      this.animator.setChargeRatio(0);
    }
  }

  public updateRemote(dt: number): void {
    if (this.targetPos && this.targetYaw !== null) {
      const dist = Vector3.Distance(this.position, this.targetPos);
      this.position = Vector3.Lerp(this.position, this.targetPos, Math.min(1, dt * 12));
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, dt * 12));
      this.root.position.copyFrom(this.position);
      this.root.rotation.y = this.yaw;
      const inferredSpeed = dist / Math.max(dt, 0.016);
      this.animState = this.animator.update(dt, inferredSpeed > 0.4 ? inferredSpeed : 0, inferredSpeed > 6.0);
    } else {
      this.animState = this.animator.update(dt, 0, false);
    }
  }

  public getPosition(): Vector3 {
    return this.position.clone();
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getForward(): Vector3 {
    return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  public getAnimState(): CharacterAnimState {
    return this.animState;
  }

  public dispose(): void {
    this.danda.dispose();
    this.root.dispose(false, true);
  }
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}
