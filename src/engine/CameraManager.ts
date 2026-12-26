import {
  Scene,
  ArcRotateCamera,
  Vector3,
  Ray,
  AbstractMesh,
} from '@babylonjs/core';

export type CameraMode = 'follow' | 'swing' | 'shot-follow';

/** Per-game third-person defaults so POV feels consistent across KhelLok titles. */
export type CameraGameProfile = 'gilli-danda' | 'kancha' | 'lagori' | 'kite-flying';

export class CameraManager {
  public readonly camera: ArcRotateCamera;
  private scene: Scene;
  private mode: CameraMode = 'follow';
  private sensitivity = 1.0;

  // Desired spherical angles & distance
  private targetAlpha = -Math.PI / 2; // behind player facing +Z
  private targetBeta = 1.22;
  private desiredRadius = 7.2;
  private currentTarget = new Vector3(0, 1.4, 0);

  private readonly minRadius = 3.2;
  private readonly maxRadius = 16.0;
  private minBeta = 0.45;
  private maxBeta = 1.48;

  private colliderMeshes: AbstractMesh[] = [];
  private targetHeightOffset = 1.55;
  private manualOrbitCooldown = 0;

  constructor(scene: Scene) {
    this.scene = scene;
    this.camera = new ArcRotateCamera(
      'thirdPersonCamera',
      this.targetAlpha,
      this.targetBeta,
      this.desiredRadius,
      this.currentTarget.clone(),
      scene
    );

    this.camera.minZ = 0.2;
    this.camera.maxZ = 350;
    this.camera.fov = 0.88;
    // We handle mouse/touch rotation ourselves via InputManager for consistent feel
    this.camera.inputs.clear();
    scene.activeCamera = this.camera;
  }

  public setColliderMeshes(meshes: AbstractMesh[]): void {
    this.colliderMeshes = meshes;
  }

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = sensitivity;
  }

  public applyGameProfile(profile: CameraGameProfile): void {
    switch (profile) {
      case 'gilli-danda':
        this.desiredRadius = 6.8;
        this.targetBeta = 1.24;
        this.targetHeightOffset = 1.48;
        this.minBeta = 0.55;
        this.maxBeta = 1.48;
        break;
      case 'kancha':
        this.desiredRadius = 4.6;
        this.targetBeta = 1.08;
        this.targetHeightOffset = 0.35;
        this.minBeta = 0.52;
        this.maxBeta = 1.42;
        break;
      case 'lagori':
        this.desiredRadius = 6.4;
        this.targetBeta = 1.24;
        this.targetHeightOffset = 1.55;
        this.minBeta = 0.58;
        this.maxBeta = 1.48;
        break;
      case 'kite-flying':
        this.desiredRadius = 8.2;
        this.targetBeta = 1.88; // Look upward from behind rooftop flyer toward the sky & kite
        this.targetHeightOffset = 2.1;
        this.minBeta = 0.85;
        this.maxBeta = 2.35;
        break;
    }
    this.camera.radius = this.desiredRadius;
    this.camera.beta = this.targetBeta;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public rotateBy(dx: number, dy: number): void {
    const scale = 0.0055 * this.sensitivity;
    this.targetAlpha -= dx * scale;
    this.targetBeta = Math.max(
      this.minBeta,
      Math.min(this.maxBeta, this.targetBeta - dy * scale)
    );
    this.manualOrbitCooldown = 1.4;
  }

  public zoomBy(step: number): void {
    this.desiredRadius = Math.max(
      this.minRadius,
      Math.min(this.maxRadius, this.desiredRadius + step * 0.85)
    );
  }

  /**
   * Returns the horizontal forward direction the camera is looking in (XZ plane).
   */
  public getForwardXZ(): Vector3 {
    const forward = this.camera.target.subtract(this.camera.position);
    forward.y = 0;
    if (forward.lengthSquared() < 0.0001) {
      return new Vector3(0, 0, 1);
    }
    return forward.normalize();
  }

  public getRightXZ(): Vector3 {
    const forward = this.getForwardXZ();
    return new Vector3(forward.z, 0, -forward.x).normalize();
  }

  public alignBehindYaw(yaw: number): void {
    // Player facing yaw -> camera behind at -yaw - PI/2
    this.targetAlpha = -yaw - Math.PI / 2;
  }

  /** Smoothly swing camera behind the character's back while running (respects manual orbit). */
  public followPlayerYaw(dt: number, yaw: number, strength = 2.8): void {
    if (this.manualOrbitCooldown > 0) return;
    const desiredAlpha = -yaw - Math.PI / 2;
    let diff = ((desiredAlpha - this.targetAlpha + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    this.targetAlpha += diff * Math.min(1, dt * strength);
  }

  /** Instantly place the rig behind the player (e.g. on spawn / reset). */
  public snapBehind(playerPos: Vector3, yaw: number): void {
    this.alignBehindYaw(yaw);
    this.currentTarget.set(
      playerPos.x,
      playerPos.y + this.targetHeightOffset,
      playerPos.z
    );
    this.camera.alpha = this.targetAlpha;
    this.camera.beta = this.targetBeta;
    this.camera.radius = this.desiredRadius;
    this.camera.setTarget(this.currentTarget);
  }

  public update(
    dt: number,
    playerPos: Vector3,
    gilliPos: Vector3,
    isChargingSwing: boolean,
    interestPoint?: Vector3 | null,
    interestWeight = 0.38
  ): void {
    if (this.manualOrbitCooldown > 0) {
      this.manualOrbitCooldown = Math.max(0, this.manualOrbitCooldown - dt);
    }
    const lerpFactor = Math.min(1, dt * 8.5);

    if (this.mode === 'shot-follow') {
      const lookTarget = new Vector3(
        gilliPos.x,
        Math.max(0.6, gilliPos.y * 0.85 + 0.4),
        gilliPos.z
      );
      this.currentTarget = Vector3.Lerp(
        this.currentTarget,
        lookTarget,
        Math.min(1, dt * 7.0)
      );
      const shotRadius = Math.min(12.5, Math.max(6.5, gilliPos.y * 0.9 + 6.8));
      this.camera.radius =
        this.camera.radius + (shotRadius - this.camera.radius) * Math.min(1, dt * 4.5);
      this.camera.beta =
        this.camera.beta + (1.16 - this.camera.beta) * Math.min(1, dt * 4.0);
      this.camera.alpha =
        this.camera.alpha + (this.targetAlpha - this.camera.alpha) * Math.min(1, dt * 3.0);
      this.camera.setTarget(this.currentTarget);
      return;
    }

    // Standard third-person follow or swing-charge framing
    let desiredTarget = new Vector3(
      playerPos.x,
      playerPos.y + this.targetHeightOffset,
      playerPos.z
    );

    let effectiveRadius = this.desiredRadius;
    let effectiveBeta = this.targetBeta;

    if (this.mode === 'swing' || isChargingSwing) {
      // Slight over-the-shoulder zoom-in during swing charge for precision
      effectiveRadius = Math.max(this.minRadius, this.desiredRadius * 0.86);
      effectiveBeta = Math.min(this.maxBeta, Math.max(0.92, this.targetBeta));
      const right = this.getRightXZ();
      desiredTarget.addInPlace(right.scale(0.45));
    }

    if (interestPoint) {
      desiredTarget = Vector3.Lerp(
        desiredTarget,
        interestPoint,
        Math.max(0, Math.min(1, interestWeight))
      );
    }

    this.currentTarget = Vector3.Lerp(this.currentTarget, desiredTarget, lerpFactor);
    this.camera.alpha += (this.targetAlpha - this.camera.alpha) * Math.min(1, dt * 14);
    this.camera.beta += (effectiveBeta - this.camera.beta) * Math.min(1, dt * 12);

    // Camera collision prevention against environment meshes
    const safeRadius = this.computeCollisionSafeRadius(
      this.currentTarget,
      this.camera.alpha,
      this.camera.beta,
      effectiveRadius
    );
    this.camera.radius += (safeRadius - this.camera.radius) * Math.min(1, dt * 12);

    // Never clip under ground (allow lower camera when looking up at a kite)
    this.camera.setTarget(this.currentTarget);
    const minCamY = this.maxBeta > Math.PI / 2 ? 0.65 : 0.45;
    if (this.camera.position.y < minCamY) {
      this.camera.position.y = minCamY;
    }
  }

  private computeCollisionSafeRadius(
    target: Vector3,
    alpha: number,
    beta: number,
    desiredDist: number
  ): number {
    if (this.colliderMeshes.length === 0) return desiredDist;

    const dir = new Vector3(
      Math.cos(alpha) * Math.sin(beta),
      Math.cos(beta),
      Math.sin(alpha) * Math.sin(beta)
    ).normalize();

    const ray = new Ray(target, dir, desiredDist);
    const hit = this.scene.pickWithRay(ray, (mesh) =>
      this.colliderMeshes.includes(mesh)
    );

    if (hit && hit.hit && hit.distance > 1.2 && hit.distance < desiredDist) {
      return Math.max(2.0, hit.distance - 0.45);
    }
    return desiredDist;
  }

  public dispose(): void {
    this.camera.dispose();
  }
}
