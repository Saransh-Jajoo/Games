import { Vector3 } from '@babylonjs/core';
import { GILLI_DANDA_PHYSICS_CONFIG } from '../config/physicsConfig';
import { GilliEntity } from '../entities/GilliEntity';
import { DandaEntity } from '../entities/DandaEntity';
import { evaluateShotAccuracy, ShotAccuracyRating } from '../gameplay/ScoringSystem';

export interface MidairContactResult {
  hit: boolean;
  contactPoint: Vector3;
  contactDistance: number;
  rating: ShotAccuracyRating;
  accuracyPercent: number;
  qualityMultiplier: number;
  launchDirection: Vector3;
}

/**
 * Closest point on 3D segment [a, b] to point p.
 */
export function closestPointOnSegment(a: Vector3, b: Vector3, p: Vector3): Vector3 {
  const ab = b.subtract(a);
  const lenSq = ab.lengthSquared();
  if (lenSq < 0.000001) return a.clone();
  const t = Math.max(0, Math.min(1, Vector3.Dot(p.subtract(a), ab) / lenSq));
  return a.add(ab.scale(t));
}

/**
 * Handles real-time collision detection between the player's Danda and the airborne Gilli,
 * trajectory calculation from swing timing/contact offset, ground bounce detection, and settling.
 */
export class GilliPhysicsController {
  private readonly config = GILLI_DANDA_PHYSICS_CONFIG;
  private settleTimer = 0;
  private prevVelY = 0;
  private flightElapsed = 0;

  public resetTracking(): void {
    this.settleTimer = 0;
    this.prevVelY = 0;
    this.flightElapsed = 0;
  }

  /**
   * Checks whether the swinging danda physically intersects the airborne gilli.
   */
  public checkMidairContact(
    danda: DandaEntity,
    gilli: GilliEntity,
    aimForwardXZ: Vector3,
    playerPos: Vector3
  ): MidairContactResult {
    const gilliPos = gilli.getPosition();
    const { start, end } = danda.getWorldSegment();
    const closestOnDanda = closestPointOnSegment(start, end, gilliPos);
    const segDist = Vector3.Distance(closestOnDanda, gilliPos);

    // Also allow a tight strike-arc check in front of the player so fast 60Hz swings never tunnel through the small gilli
    const strikeCenter = playerPos
      .add(new Vector3(0, Math.max(0.75, Math.min(1.65, gilliPos.y)), 0))
      .add(aimForwardXZ.scale(0.85));
    const arcDist = Vector3.Distance(strikeCenter, gilliPos);

    const effectiveDist = Math.min(segDist, arcDist * 0.92);
    const evaluation = evaluateShotAccuracy(
      effectiveDist,
      this.config.sweetSpotRadius,
      this.config.contactDetectionRadius
    );

    if (evaluation.rating === 'miss' || gilliPos.y < 0.14) {
      return {
        hit: false,
        contactPoint: closestOnDanda,
        contactDistance: effectiveDist,
        rating: 'miss',
        accuracyPercent: 0,
        qualityMultiplier: 0,
        launchDirection: aimForwardXZ.clone(),
      };
    }

    // Compute outgoing trajectory from aim direction, gilli height (timing), and lateral contact offset
    const forward = aimForwardXZ.clone();
    forward.y = 0;
    if (forward.lengthSquared() < 0.001) forward.set(0, 0, 1);
    forward.normalize();

    const right = new Vector3(forward.z, 0, -forward.x).normalize();

    // Off-center lateral deflection
    const rel = gilliPos.subtract(strikeCenter);
    const lateralOffset = Vector3.Dot(rel, right);
    const lateralDeflect = Math.max(-0.28, Math.min(0.28, lateralOffset * 0.45));

    // Loft angle depends on vertical timing: hitting slightly low gives higher loft, peak height gives optimal 32-38° drive
    const heightNorm = Math.max(0, Math.min(1, (gilliPos.y - 0.35) / 1.4));
    const loftY = 0.56 + (1 - heightNorm) * 0.28;

    const launchDirection = forward
      .add(right.scale(lateralDeflect))
      .add(new Vector3(0, loftY, 0))
      .normalize();

    return {
      hit: true,
      contactPoint: closestOnDanda,
      contactDistance: effectiveDist,
      rating: evaluation.rating,
      accuracyPercent: evaluation.percent,
      qualityMultiplier: evaluation.qualityMultiplier,
      launchDirection,
    };
  }

  /**
   * Monitors airborne gilli for ground bounces and final resting state.
   */
  public stepFlightMonitoring(
    dt: number,
    gilli: GilliEntity
  ): { bounced: boolean; bounceSpeed: number; settled: boolean; hitGroundBeforeStrike: boolean } {
    this.flightElapsed += dt;
    const pos = gilli.getPosition();
    const linVel = gilli.getLinearVelocity();
    const angVel = gilli.getAngularVelocity();

    let bounced = false;
    let bounceSpeed = 0;

    // Detect downward-to-upward bounce near ground
    if (pos.y < 0.16 && this.prevVelY < -1.2 && linVel.y > -0.3) {
      bounced = true;
      bounceSpeed = Math.abs(this.prevVelY);
    }
    this.prevVelY = linVel.y;

    const hitGroundBeforeStrike =
      this.flightElapsed > 0.22 && pos.y <= 0.11 && linVel.y <= 0.35;

    const linSpeed = linVel.length();
    const angSpeed = angVel.length();

    if (
      pos.y < 0.24 &&
      linSpeed < this.config.settleLinearSpeed &&
      angSpeed < this.config.settleAngularSpeed
    ) {
      this.settleTimer += dt;
    } else {
      this.settleTimer = 0;
    }

    // Safety cap: if gilli rolls for > 9 seconds, consider it settled
    const settled =
      this.settleTimer >= this.config.settleHoldTime || this.flightElapsed > 9.5;

    return { bounced, bounceSpeed, settled, hitGroundBeforeStrike };
  }
}
