import { describe, it, expect } from 'vitest';
import {
  computeLagoriRoundScore,
  countScatteredStones,
  getStartingLivesForRuleSet,
} from '../src/games/lagori/lagoriRules';

describe('Lagori Rules & Scoring', () => {
  it('counts stones scattered beyond the central stacking pad', () => {
    const count = countScatteredStones([
      { x: 0.1, y: 0.05, z: 0.1 },
      { x: 1.4, y: 0.05, z: 0.2 },
      { x: -2.1, y: 0.05, z: -0.9 },
    ]);
    expect(count).toBe(2);
  });

  it('applies regional rule sets for starting lives', () => {
    expect(getStartingLivesForRuleSet('standard')).toBe(3);
    expect(getStartingLivesForRuleSet('sudden-death')).toBe(1);
  });

  it('calculates Lagori victory score with stone, win, time, and life bonuses', () => {
    const pts = computeLagoriRoundScore({
      stonesStacked: 7,
      wonRound: true,
      timeRemainingSec: 40,
      livesRemaining: 2,
    });
    expect(pts).toBe(350 + 300 + 160 + 100);
  });
});
