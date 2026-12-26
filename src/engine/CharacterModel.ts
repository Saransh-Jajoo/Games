import {
  Scene,
  TransformNode,
  MeshBuilder,
  DynamicTexture,
  Color3,
  Vector3,
  ShadowGenerator,
  Mesh,
  StandardMaterial,
} from '@babylonjs/core';
import { CharacterCustomization } from '../platform/types';
import { createStylizedPBR } from './MaterialLibrary';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'interact' | 'throw';

/**
 * Reusable stylized KhelLok humanoid character rig with customizable colors, headgear,
 * smooth locomotion, jumping, and remote multiplayer interpolation.
 */
export class CharacterModel {
  public readonly root: TransformNode;
  public readonly rightHand: TransformNode;
  public readonly leftHand: TransformNode;
  private readonly torso: TransformNode;
  private readonly head: TransformNode;
  private readonly leftArm: TransformNode;
  private readonly rightArm: TransformNode;
  private readonly leftLeg: TransformNode;
  private readonly rightLeg: TransformNode;
  private readonly meshes: Mesh[] = [];

  private position = Vector3.Zero();
  private yaw = 0;
  private velocityY = 0;
  private isGrounded = true;
  private moveSpeed = 0;
  private isRunning = false;
  private time = 0;
  private actionTimer = 0;
  private activeAction: 'none' | 'interact' | 'throw' = 'none';
  private animState: CharacterAnimState = 'idle';

  private targetPos: Vector3 | null = null;
  private targetYaw: number | null = null;

  constructor(
    scene: Scene,
    name: string,
    customization: CharacterCustomization,
    options: {
      shadowGenerator?: ShadowGenerator | null;
      showNameplate?: boolean;
      spawnPos?: Vector3;
    } = {}
  ) {
    this.root = new TransformNode(`${name}_root`, scene);
    if (options.spawnPos) {
      this.position.copyFrom(options.spawnPos);
      this.root.position.copyFrom(this.position);
    }

    const skinMat = createStylizedPBR(scene, `${name}_skin`, Color3.FromHexString(customization.skinTone), 0.72);
    const kurtaMat = createStylizedPBR(scene, `${name}_kurta`, Color3.FromHexString(customization.kurtaColor), 0.82);
    const accentMat = createStylizedPBR(scene, `${name}_accent`, Color3.FromHexString(customization.accentColor), 0.65);
    const trouserMat = createStylizedPBR(scene, `${name}_trouser`, Color3.FromHexString(customization.trouserColor), 0.88);
    const hairMat = createStylizedPBR(scene, `${name}_hair`, new Color3(0.1, 0.08, 0.07), 0.85);
    const shoeMat = createStylizedPBR(scene, `${name}_shoe`, new Color3(0.32, 0.19, 0.1), 0.78);

    // Torso (Kurta with waist sash)
    this.torso = new TransformNode(`${name}_torso`, scene);
    this.torso.parent = this.root;
    this.torso.position = new Vector3(0, 1.02, 0);

    const torsoMesh = MeshBuilder.CreateBox(`${name}_torsoMesh`, { width: 0.52, height: 0.68, depth: 0.3 }, scene);
    torsoMesh.parent = this.torso;
    torsoMesh.position.y = 0.12;
    torsoMesh.material = kurtaMat;
    this.meshes.push(torsoMesh);

    const placket = MeshBuilder.CreateBox(`${name}_placket`, { width: 0.11, height: 0.42, depth: 0.32 }, scene);
    placket.parent = this.torso;
    placket.position.y = 0.22;
    placket.material = accentMat;
    this.meshes.push(placket);

    const sash = MeshBuilder.CreateBox(`${name}_sash`, { width: 0.55, height: 0.09, depth: 0.33 }, scene);
    sash.parent = this.torso;
    sash.position.y = -0.14;
    sash.material = accentMat;
    this.meshes.push(sash);

    // Head + customizable headgear
    this.head = new TransformNode(`${name}_head`, scene);
    this.head.parent = this.torso;
    this.head.position = new Vector3(0, 0.52, 0);

    const headMesh = MeshBuilder.CreateSphere(`${name}_headMesh`, { diameter: 0.37, segments: 14 }, scene);
    headMesh.parent = this.head;
    headMesh.position.y = 0.16;
    headMesh.material = skinMat;
    this.meshes.push(headMesh);

    const hair = MeshBuilder.CreateSphere(`${name}_hair`, { diameter: 0.39, segments: 12 }, scene);
    hair.parent = this.head;
    hair.position = new Vector3(0, 0.21, -0.02);
    hair.scaling = new Vector3(1, 0.72, 1.02);
    hair.material = hairMat;
    this.meshes.push(hair);

    if (customization.headgear === 'headband') {
      const band = MeshBuilder.CreateCylinder(`${name}_headband`, { diameter: 0.39, height: 0.055, tessellation: 14 }, scene);
      band.parent = this.head;
      band.position.y = 0.22;
      band.material = accentMat;
      this.meshes.push(band);
    } else if (customization.headgear === 'turban') {
      const pagdi = MeshBuilder.CreateTorus(`${name}_turban`, { diameter: 0.34, thickness: 0.15, tessellation: 16 }, scene);
      pagdi.parent = this.head;
      pagdi.position.y = 0.3;
      pagdi.material = accentMat;
      this.meshes.push(pagdi);
      const top = MeshBuilder.CreateSphere(`${name}_turbanTop`, { diameter: 0.34, segments: 10 }, scene);
      top.parent = this.head;
      top.position.y = 0.33;
      top.scaling = new Vector3(1, 0.65, 1);
      top.material = kurtaMat;
      this.meshes.push(top);
    } else if (customization.headgear === 'cap') {
      const cap = MeshBuilder.CreateSphere(`${name}_cap`, { diameter: 0.4, segments: 12 }, scene);
      cap.parent = this.head;
      cap.position.y = 0.26;
      cap.scaling = new Vector3(1, 0.55, 1);
      cap.material = accentMat;
      this.meshes.push(cap);
      const visor = MeshBuilder.CreateBox(`${name}_visor`, { width: 0.26, height: 0.03, depth: 0.18 }, scene);
      visor.parent = this.head;
      visor.position = new Vector3(0, 0.24, 0.2);
      visor.material = accentMat;
      this.meshes.push(visor);
    }

    // Expressive eyes
    const eyeMat = createStylizedPBR(scene, `${name}_eye`, new Color3(0.06, 0.06, 0.06), 0.2);
    [-0.065, 0.065].forEach((ex, i) => {
      const eye = MeshBuilder.CreateSphere(`${name}_eye_${i}`, { diameter: 0.048, segments: 8 }, scene);
      eye.parent = this.head;
      eye.position = new Vector3(ex, 0.17, 0.16);
      eye.material = eyeMat;
      this.meshes.push(eye);
    });

    // Arms
    const buildArm = (side: -1 | 1, id: string) => {
      const pivot = new TransformNode(`${name}_${id}`, scene);
      pivot.parent = this.torso;
      pivot.position = new Vector3(side * 0.35, 0.38, 0);

      const sleeve = MeshBuilder.CreateCylinder(`${name}_${id}Sleeve`, { diameter: 0.16, height: 0.34, tessellation: 10 }, scene);
      sleeve.parent = pivot;
      sleeve.position.y = -0.15;
      sleeve.material = kurtaMat;
      this.meshes.push(sleeve);

      const forearm = MeshBuilder.CreateCylinder(`${name}_${id}Forearm`, { diameter: 0.13, height: 0.28, tessellation: 10 }, scene);
      forearm.parent = pivot;
      forearm.position.y = -0.42;
      forearm.material = skinMat;
      this.meshes.push(forearm);

      const hand = new TransformNode(`${name}_${id}Hand`, scene);
      hand.parent = pivot;
      hand.position = new Vector3(0, -0.56, 0);

      return { pivot, hand };
    };

    const lArm = buildArm(-1, 'leftArm');
    const rArm = buildArm(1, 'rightArm');
    this.leftArm = lArm.pivot;
    this.rightArm = rArm.pivot;
    this.leftHand = lArm.hand;
    this.rightHand = rArm.hand;

    // Legs
    const buildLeg = (side: -1 | 1, id: string) => {
      const pivot = new TransformNode(`${name}_${id}`, scene);
      pivot.parent = this.root;
      pivot.position = new Vector3(side * 0.15, 0.8, 0);

      const leg = MeshBuilder.CreateCylinder(`${name}_${id}Mesh`, { diameterTop: 0.19, diameterBottom: 0.15, height: 0.72, tessellation: 10 }, scene);
      leg.parent = pivot;
      leg.position.y = -0.36;
      leg.material = trouserMat;
      this.meshes.push(leg);

      const shoe = MeshBuilder.CreateBox(`${name}_${id}Shoe`, { width: 0.16, height: 0.1, depth: 0.26 }, scene);
      shoe.parent = pivot;
      shoe.position = new Vector3(0, -0.75, 0.04);
      shoe.material = shoeMat;
      this.meshes.push(shoe);

      return pivot;
    };

    this.leftLeg = buildLeg(-1, 'leftLeg');
    this.rightLeg = buildLeg(1, 'rightLeg');

    if (options.showNameplate && customization.playerName) {
      const badge = MeshBuilder.CreatePlane(`${name}_badge`, { width: 1.6, height: 0.38 }, scene);
      badge.parent = this.root;
      badge.position = new Vector3(0, 2.34, 0);
      badge.billboardMode = Mesh.BILLBOARDMODE_ALL;

      const tex = new DynamicTexture(`${name}_badgeTex`, { width: 256, height: 64 }, scene, false);
      const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
      ctx.fillStyle = 'rgba(20, 12, 10, 0.82)';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = customization.accentColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 60);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customization.playerName.slice(0, 14), 128, 34);
      tex.update();

      const badgeMat = new StandardMaterial(`${name}_badgeMat`, scene);
      badgeMat.diffuseTexture = tex;
      badgeMat.emissiveTexture = tex;
      badgeMat.disableLighting = true;
      badge.material = badgeMat;
      this.meshes.push(badge);
    }

    if (options.shadowGenerator) {
      this.meshes.forEach((m) => options.shadowGenerator!.addShadowCaster(m, true));
    }
  }

  public triggerJump(): void {
    if (this.isGrounded) {
      this.velocityY = 6.2;
      this.isGrounded = false;
    }
  }

  public triggerThrow(): void {
    this.activeAction = 'throw';
    this.actionTimer = 0.36;
  }

  public triggerInteract(): void {
    this.activeAction = 'interact';
    this.actionTimer = 0.32;
  }

  public moveLocal(
    dt: number,
    moveX: number,
    moveZ: number,
    isRunning: boolean,
    camFwdXZ: Vector3,
    camRightXZ: Vector3,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    groundY = 0
  ): void {
    const dir = camFwdXZ.scale(moveZ).add(camRightXZ.scale(moveX));
    dir.y = 0;
    const len = dir.length();

    if (len > 0.05) {
      dir.scaleInPlace(1 / len);
      const speed = isRunning ? 8.6 : 5.0;
      this.moveSpeed = speed * Math.min(1, len);
      this.isRunning = isRunning;

      this.position.x = Math.max(bounds.minX, Math.min(bounds.maxX, this.position.x + dir.x * this.moveSpeed * dt));
      this.position.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, this.position.z + dir.z * this.moveSpeed * dt));

      const desiredYaw = Math.atan2(dir.x, dir.z);
      this.yaw = lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * 11));
    } else {
      this.moveSpeed = 0;
      this.isRunning = false;
    }

    // Vertical jump & gravity
    if (!this.isGrounded || this.position.y > groundY) {
      this.velocityY -= 16.5 * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      this.position.y = groundY;
    }

    this.root.position.copyFrom(this.position);
    this.root.rotation.y = this.yaw;
    this.animate(dt);
  }

  public setPositionAndYaw(pos: Vector3, yaw: number): void {
    this.position.copyFrom(pos);
    this.yaw = yaw;
    this.root.position.copyFrom(this.position);
    this.root.rotation.y = this.yaw;
  }

  public facePoint(point: Vector3): void {
    const dx = point.x - this.position.x;
    const dz = point.z - this.position.z;
    if (Math.hypot(dx, dz) > 0.06) {
      this.yaw = Math.atan2(dx, dz);
      this.root.rotation.y = this.yaw;
    }
  }

  public setRemoteState(x: number, y: number, z: number, yaw: number, animState: string): void {
    this.targetPos = new Vector3(x, y, z);
    this.targetYaw = yaw;
    if (animState === 'throw') this.triggerThrow();
    else if (animState === 'interact') this.triggerInteract();
  }

  public updateRemote(dt: number): void {
    if (this.targetPos && this.targetYaw !== null) {
      const dist = Vector3.Distance(this.position, this.targetPos);
      this.position = Vector3.Lerp(this.position, this.targetPos, Math.min(1, dt * 12));
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, dt * 12));
      this.root.position.copyFrom(this.position);
      this.root.rotation.y = this.yaw;
      this.moveSpeed = dist / Math.max(dt, 0.016);
      this.isRunning = this.moveSpeed > 6;
    }
    this.animate(dt);
  }

  private animate(dt: number): void {
    this.time += dt;
    if (this.actionTimer > 0) {
      this.actionTimer -= dt;
      if (this.actionTimer <= 0) this.activeAction = 'none';
    }

    if (!this.isGrounded) {
      this.animState = 'jump';
      this.leftLeg.rotation.x = -0.35;
      this.rightLeg.rotation.x = 0.4;
      this.leftArm.rotation.x = -0.7;
      this.rightArm.rotation.x = -0.7;
      return;
    }

    if (this.moveSpeed > 0.3) {
      this.animState = this.isRunning ? 'run' : 'walk';
      const freq = this.isRunning ? 12.5 : 8.0;
      const amp = this.isRunning ? 0.78 : 0.48;
      const c = Math.sin(this.time * freq);
      this.leftLeg.rotation.x = c * amp;
      this.rightLeg.rotation.x = -c * amp;
      this.leftArm.rotation.x = -c * amp * 0.85;
      if (this.activeAction === 'none') {
        this.rightArm.rotation.x = c * amp * 0.85;
      }
      this.torso.position.y = 1.02 + Math.abs(Math.cos(this.time * freq)) * 0.05;
      this.torso.rotation.x = this.isRunning ? 0.14 : 0.05;
    } else {
      this.animState = 'idle';
      this.leftLeg.rotation.x *= 0.82;
      this.rightLeg.rotation.x *= 0.82;
      this.leftArm.rotation.x = Math.sin(this.time * 2.2) * 0.05;
      if (this.activeAction === 'none') {
        this.rightArm.rotation.x = -Math.sin(this.time * 2.2) * 0.05;
      }
      this.torso.position.y = 1.02 + Math.sin(this.time * 2.4) * 0.018;
      this.torso.rotation.x *= 0.85;
    }

    if (this.activeAction === 'throw') {
      this.animState = 'throw';
      const p = 1 - this.actionTimer / 0.36;
      this.rightArm.rotation.x = -1.8 + p * 2.6;
      this.torso.rotation.y = -0.5 + p * 1.0;
    } else if (this.activeAction === 'interact') {
      this.animState = 'interact';
      this.torso.rotation.x = 0.38;
      this.rightArm.rotation.x = 0.8;
    } else {
      this.torso.rotation.y *= 0.85;
    }
  }

  public getPosition(): Vector3 {
    return this.position.clone();
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getAnimState(): CharacterAnimState {
    return this.animState;
  }

  public dispose(): void {
    this.root.dispose(false, true);
  }
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}
