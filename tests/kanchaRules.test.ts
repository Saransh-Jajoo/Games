import { describe, it, expect } from 'vitest';
import {
  evaluateKanchaShot,
  isMarbleOutsideRing,
  KANCHA_RING_RADIUS,
} from '../src/games/kancha/kanchaRules';

describe('Kancha Rules & Scoring', () => {
  it('detects marbles knocked outside the chalk ring', () => {
    expect(isMarbleOutsideRing(0.5, 0.5, KANCHA_RING_RADIUS)).toBe(false);
    expect(isMarbleOutsideRing(2.0, 0.2, KANCHA_RING_RADIUS)).toBe(true);
  });

  it('awards called-shot double points and multi-knockout combo bonus', () => {
    const outcome = evaluateKanchaShot(
      [
        { id: 0, x: 2.2, z: 0.1, knockedOut: false },
        { id: 1, x: -2.1, z: 0.4, knockedOut: false },
        { id: 2, x: 0.3, z: 0.2, knockedOut: false },
      ],
      0,
      'called-shot'
    );

    expect(outcome.newlyKnockedOutIds).toEqual([0, 1]);
    expect(outcome.calledTargetKnockedOut).toBe(true);
    // 200 (called) + 75 (other) + 80 (2-marble combo)
    expect(outcome.pointsEarned).toBe(355);
  });
});
