import {
  Scene,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Quaternion,
  PhysicsAggregate,
  PhysicsShapeType,
  PhysicsMotionType,
  TrailMesh,
} from '@babylonjs/core';
import { PhysicsManager } from '../../../engine/PhysicsManager';
import { GILLI_DANDA_PHYSICS_CONFIG } from '../config/physicsConfig';

/**
 * Physical 3D Gilli — double-tapered wooden peg backed by a real Havok rigid body.
 */
export class GilliEntity {
  public readonly mesh: Mesh;
  public readonly aggregate: PhysicsAggregate;
  private readonly trail: TrailMesh;
  private readonly config = GILLI_DANDA_PHYSICS_CONFIG;
  private isKinematic = false;

  constructor(scene: Scene, physics: PhysicsManager) {
    const halfLen = this.config.gilliLength / 2;
    const taper = this.config.gilliTaperLength;
    const r = this.config.gilliRadius;

    // Lathe profile for authentic double-tapered gilli along local Y axis
    const shape = [
      new Vector3(0.002, -halfLen, 0),
      new Vector3(r * 0.55, -halfLen + taper * 0.55, 0),
      new Vector3(r, -halfLen + taper, 0),
      new Vector3(r, halfLen - taper, 0),
      new Vector3(r * 0.55, halfLen - taper * 0.55, 0),
      new Vector3(0.002, halfLen, 0),
    ];

    this.mesh = MeshBuilder.CreateLathe(
      'gilliMesh',
      {
        shape,
        tessellation: 14,
        sideOrientation: Mesh.DOUBLESIDE,
      },
      scene
    );

    // Lay flat horizontally on spawn
    this.mesh.rotationQuaternion = Quaternion.RotationAxis(new Vector3(0, 0, 1), Math.PI / 2);
    this.mesh.position = new Vector3(
      this.config.gilliSpawn.x,
      this.config.gilliSpawn.y,
      this.config.gilliSpawn.z
    );

    const gilliMat = new StandardMaterial('gilliWoodMat', scene);
    gilliMat.diffuseColor = new Color3(0.86, 0.58, 0.25);
    gilliMat.specularColor = new Color3(0.3, 0.22, 0.14);
    this.mesh.material = gilliMat;

    // Bright painted center band so 3D spin is super visible in flight
    const stripe = MeshBuilder.CreateCylinder(
      'gilliStripe',
      { diameter: r * 2.08, height: 0.055, tessellation: 14 },
      scene
    );
    stripe.parent = this.mesh;
    const stripeMat = new StandardMaterial('gilliStripeMat', scene);
    stripeMat.diffuseColor = new Color3(0.95, 0.22, 0.12);
    stripeMat.emissiveColor = new Color3(0.28, 0.05, 0.02);
    stripe.material = stripeMat;

    // Real Havok rigid body using convex hull of the double-tapered lathe mesh
    this.aggregate = physics.createBody(this.mesh, PhysicsShapeType.CONVEX_HULL, {
      mass: this.config.gilliMass,
      friction: this.config.groundFriction,
      restitution: this.config.restitution,
      linearDamping: this.config.linearDamping,
      angularDamping: this.config.angularDamping,
    });

    // Subtle golden flight trail (enabled only while flying)
    this.trail = new TrailMesh('gilliTrail', this.mesh, scene, 0.038, 22, false);
    const trailMat = new StandardMaterial('gilliTrailMat', scene);
    trailMat.emissiveColor = new Color3(1.0, 0.72, 0.2);
    trailMat.alpha = 0.55;
    trailMat.disableLighting = true;
    this.trail.material = trailMat;
    this.trail.stop();
  }

  public setTrailActive(active: boolean): void {
    if (active) {
      this.trail.start();
    } else {
      this.trail.stop();
    }
  }

  public getPosition(): Vector3 {
    return this.mesh.position.clone();
  }

  public getRotationQuaternion(): Quaternion {
    return this.mesh.rotationQuaternion
      ? this.mesh.rotationQuaternion.clone()
      : Quaternion.Identity();
  }

  public getLinearVelocity(): Vector3 {
    const out = Vector3.Zero();
    this.aggregate.body.getLinearVelocityToRef(out);
    return out;
  }

  public getAngularVelocity(): Vector3 {
    const out = Vector3.Zero();
    this.aggregate.body.getAngularVelocityToRef(out);
    return out;
  }

  /**
   * Returns the world-space position of one tapered tip of the gilli.
   */
  public getTipWorldPosition(): Vector3 {
    const q = this.getRotationQuaternion();
    const localTip = new Vector3(0, this.config.gilliLength * 0.44, 0);
    const worldOffset = Vector3.Zero();
    localTip.rotateByQuaternionToRef(q, worldOffset);
    return this.mesh.position.add(worldOffset);
  }

  public setDynamic(dynamic: boolean): void {
    this.isKinematic = !dynamic;
    this.aggregate.body.setMotionType(
      dynamic ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.ANIMATED
    );
  }

  /**
   * Used in multiplayer when the server is authoritative over gilli physics.
   */
  public setAuthoritativeTransform(pos: Vector3, rot: Quaternion): void {
    if (!this.isKinematic) {
      this.setDynamic(false);
    }
    this.aggregate.body.setTargetTransform(pos, rot);
    this.mesh.position.copyFrom(pos);
    this.mesh.rotationQuaternion = rot.clone();
  }

  public resetTo(position: Vector3): void {
    this.setDynamic(true);
    const flatRot = Quaternion.RotationAxis(new Vector3(0, 0, 1), Math.PI / 2);
    this.aggregate.body.disablePreStep = false;
    this.mesh.position.copyFrom(position);
    this.mesh.rotationQuaternion = flatRot;
    this.aggregate.body.setLinearVelocity(Vector3.Zero());
    this.aggregate.body.setAngularVelocity(Vector3.Zero());
    this.setTrailActive(false);
  }

  /**
   * Phase 2: Strike one tapered end of the gilli to flip it into the air.
   * Applies an actual off-center Havok impulse at the tip contact point!
   */
  public applyTipLiftImpulse(forwardDir: Vector3): void {
    this.setDynamic(true);
    const dir = forwardDir.clone();
    dir.y = 0;
    if (dir.lengthSquared() < 0.001) dir.set(0, 0, 1);
    dir.normalize();

    const tipPos = this.getTipWorldPosition();
    const impulse = new Vector3(
      dir.x * this.config.liftImpulse * 0.14,
      this.config.liftImpulse,
      dir.z * this.config.liftImpulse * 0.14
    );

    // Apply impulse at the tapered tip -> generates both upward lift AND realistic tumbling spin!
    this.aggregate.body.applyImpulse(impulse, tipPos);

    // Reinforce crisp end-over-end rotation about the horizontal axis perpendicular to forward
    const spinAxis = new Vector3(dir.z, 0.25, -dir.x).normalize();
    this.aggregate.body.setAngularVelocity(
      spinAxis.scale(15.5 * this.config.liftTorqueScale)
    );
    this.setTrailActive(true);
  }

  /**
   * Phase 3: Midair strike by the danda.
   * Computes linear + angular impulse based on swing direction, power, and exact contact offset.
   */
  public applyMidairStrikeImpulse(
    swingDir: Vector3,
    powerRatio: number,
    contactPoint: Vector3,
    qualityMultiplier: number
  ): void {
    this.setDynamic(true);
    const clampedPower = Math.max(
      this.config.minSwingPower,
      Math.min(this.config.maxSwingPower, powerRatio)
    );

    // Reset current downward fall slightly so strike feels crisp and responsive
    const currentVel = this.getLinearVelocity();
    this.aggregate.body.setLinearVelocity(
      new Vector3(currentVel.x * 0.2, Math.max(0, currentVel.y * 0.25), currentVel.z * 0.2)
    );

    const impulseMag = this.config.swingImpulse * clampedPower * qualityMultiplier;
    const impulse = swingDir.normalize().scale(impulseMag);

    // Apply impulse at actual contact point for authentic spin & trajectory variation
    this.aggregate.body.applyImpulse(impulse, contactPoint);

    // Add realistic gyroscopic spin based on off-center contact
    const offset = contactPoint.subtract(this.mesh.position);
    const torqueSpin = Vector3.Cross(offset, impulse).scale(26);
    const baseSpin = new Vector3(
      -swingDir.z * 18 * clampedPower,
      (Math.random() - 0.5) * 8,
      swingDir.x * 18 * clampedPower
    );
    this.aggregate.body.setAngularVelocity(baseSpin.add(torqueSpin));
    this.setTrailActive(true);
  }

  public dispose(): void {
    this.trail.dispose();
    this.aggregate.dispose();
    this.mesh.dispose();
  }
}
