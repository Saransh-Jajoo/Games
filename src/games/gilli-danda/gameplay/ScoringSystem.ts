export type ShotAccuracyRating = 'perfect' | 'good' | 'glancing' | 'miss';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ShotRecord {
  attemptNumber: number;
  distanceMeters: number;
  points: number;
  accuracyRating: ShotAccuracyRating;
  accuracyPercent: number;
  powerUsed: number;
  inCorridor: boolean;
}

export interface ScoreSummary {
  attempts: number;
  maxAttempts: number | null;
  totalScore: number;
  bestDistance: number;
  lastDistance: number;
  averageAccuracy: number;
  isComplete: boolean;
  shots: ShotRecord[];
}

/**
 * Horizontal (XZ plane) distance traveled by the gilli in meters.
 */
export function computeHorizontalDistance(origin: Vec3Like, landing: Vec3Like): number {
  const dx = landing.x - origin.x;
  const dz = landing.z - origin.z;
  const dist = Math.hypot(dx, dz);
  return Math.round(dist * 100) / 100;
}

/**
 * Evaluates strike accuracy based on how close the danda contact point was to the gilli center.
 */
export function evaluateShotAccuracy(
  contactDistance: number,
  sweetSpotRadius: number,
  maxContactRadius: number
): { rating: ShotAccuracyRating; percent: number; qualityMultiplier: number } {
  if (contactDistance > maxContactRadius || contactDistance < 0) {
    return { rating: 'miss', percent: 0, qualityMultiplier: 0 };
  }

  if (contactDistance <= sweetSpotRadius) {
    const ratio = 1 - contactDistance / Math.max(0.001, sweetSpotRadius);
    return {
      rating: 'perfect',
      percent: Math.round(88 + ratio * 12),
      qualityMultiplier: 1.16,
    };
  }

  const normalized =
    (contactDistance - sweetSpotRadius) /
    Math.max(0.001, maxContactRadius - sweetSpotRadius);

  if (normalized <= 0.55) {
    return {
      rating: 'good',
      percent: Math.round(62 + (1 - normalized / 0.55) * 25),
      qualityMultiplier: 0.94,
    };
  }

  return {
    rating: 'glancing',
    percent: Math.round(30 + (1 - normalized) * 30),
    qualityMultiplier: 0.68,
  };
}

/**
 * Simplified distance-based scoring system for the initial prototype.
 * (Regional variations of Gilli Danda use varied danda-length and pit-return rules.)
 */
export function calculateShotPoints(
  distanceMeters: number,
  rating: ShotAccuracyRating,
  inCorridor: boolean
): number {
  if (rating === 'miss' || distanceMeters < 0.5) {
    return 0;
  }

  const basePoints = Math.round(distanceMeters * 10);
  const accuracyBonus =
    rating === 'perfect' ? 50 : rating === 'good' ? 25 : 10;
  const corridorBonus = inCorridor && distanceMeters >= 5 ? 20 : 0;

  return basePoints + accuracyBonus + corridorBonus;
}

export class ScoreTracker {
  private shots: ShotRecord[] = [];
  private maxAttempts: number | null;
  private bestDistance = 0;

  constructor(maxAttempts: number | null = null) {
    this.maxAttempts = maxAttempts;
  }

  public setMaxAttempts(maxAttempts: number | null): void {
    this.maxAttempts = maxAttempts;
  }

  public recordShot(params: {
    distanceMeters: number;
    accuracyRating: ShotAccuracyRating;
    accuracyPercent: number;
    powerUsed: number;
    inCorridor: boolean;
  }): ShotRecord {
    const attemptNumber = this.shots.length + 1;
    const points = calculateShotPoints(
      params.distanceMeters,
      params.accuracyRating,
      params.inCorridor
    );

    const record: ShotRecord = {
      attemptNumber,
      distanceMeters: params.distanceMeters,
      points,
      accuracyRating: params.accuracyRating,
      accuracyPercent: params.accuracyPercent,
      powerUsed: Math.round(params.powerUsed * 100),
      inCorridor: params.inCorridor,
    };

    this.shots.push(record);
    if (record.distanceMeters > this.bestDistance) {
      this.bestDistance = record.distanceMeters;
    }

    return record;
  }

  public getSummary(): ScoreSummary {
    const totalScore = this.shots.reduce((sum, s) => sum + s.points, 0);
    const avgAccuracy =
      this.shots.length > 0
        ? Math.round(
            this.shots.reduce((sum, s) => sum + s.accuracyPercent, 0) /
              this.shots.length
          )
        : 0;
    const lastDistance =
      this.shots.length > 0
        ? this.shots[this.shots.length - 1].distanceMeters
        : 0;

    return {
      attempts: this.shots.length,
      maxAttempts: this.maxAttempts,
      totalScore,
      bestDistance: this.bestDistance,
      lastDistance,
      averageAccuracy: avgAccuracy,
      isComplete:
        this.maxAttempts !== null && this.shots.length >= this.maxAttempts,
      shots: [...this.shots],
    };
  }

  public reset(): void {
    this.shots = [];
    this.bestDistance = 0;
  }
}
