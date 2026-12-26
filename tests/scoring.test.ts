import { describe, it, expect } from 'vitest';
import {
  computeHorizontalDistance,
  evaluateShotAccuracy,
  calculateShotPoints,
  ScoreTracker,
} from '../src/games/gilli-danda/gameplay/ScoringSystem';

describe('Gilli Danda ScoringSystem', () => {
  it('computes horizontal XZ distance ignoring vertical Y height', () => {
    const d = computeHorizontalDistance(
      { x: 0, y: 0.06, z: 0 },
      { x: 3, y: 5.5, z: 4 }
    );
    expect(d).toBe(5);
  });

  it('evaluates perfect, good, glancing, and miss accuracy ratings', () => {
    const perfect = evaluateShotAccuracy(0.1, 0.28, 0.72);
    expect(perfect.rating).toBe('perfect');
    expect(perfect.percent).toBeGreaterThanOrEqual(88);
    expect(perfect.qualityMultiplier).toBeGreaterThan(1.0);

    const good = evaluateShotAccuracy(0.45, 0.28, 0.72);
    expect(good.rating).toBe('good');

    const glancing = evaluateShotAccuracy(0.65, 0.28, 0.72);
    expect(glancing.rating).toBe('glancing');

    const miss = evaluateShotAccuracy(0.95, 0.28, 0.72);
    expect(miss.rating).toBe('miss');
    expect(miss.percent).toBe(0);
  });

  it('calculates points with distance, accuracy bonus, and corridor bonus', () => {
    expect(calculateShotPoints(25, 'perfect', true)).toBe(250 + 50 + 20);
    expect(calculateShotPoints(25, 'good', false)).toBe(250 + 25);
    expect(calculateShotPoints(0, 'miss', false)).toBe(0);
    expect(calculateShotPoints(0.2, 'glancing', true)).toBe(0);
  });

  it('tracks best distance, average accuracy, and 5-shot challenge completion', () => {
    const tracker = new ScoreTracker(5);

    tracker.recordShot({
      distanceMeters: 18.5,
      accuracyRating: 'good',
      accuracyPercent: 80,
      powerUsed: 0.7,
      inCorridor: true,
    });
    tracker.recordShot({
      distanceMeters: 34.2,
      accuracyRating: 'perfect',
      accuracyPercent: 96,
      powerUsed: 0.95,
      inCorridor: true,
    });

    let summary = tracker.getSummary();
    expect(summary.attempts).toBe(2);
    expect(summary.bestDistance).toBe(34.2);
    expect(summary.averageAccuracy).toBe(88);
    expect(summary.isComplete).toBe(false);

    for (let i = 0; i < 3; i++) {
      tracker.recordShot({
        distanceMeters: 12,
        accuracyRating: 'glancing',
        accuracyPercent: 50,
        powerUsed: 0.5,
        inCorridor: false,
      });
    }

    summary = tracker.getSummary();
    expect(summary.attempts).toBe(5);
    expect(summary.isComplete).toBe(true);

    tracker.reset();
    expect(tracker.getSummary().attempts).toBe(0);
    expect(tracker.getSummary().bestDistance).toBe(0);
  });
});
