import { describe, it, expect } from 'vitest';
import {
  computeLevelFromXP,
  createDefaultProfile,
  recordGamePlayed,
} from '../src/platform/profileStore';

describe('KhelLok Profile, XP & Achievements', () => {
  it('awards XP, unlocks first_match and game-specific achievements, and updates leaderboards', () => {
    const initial = createDefaultProfile();
    const { nextProfile, newlyUnlocked, xpGained } = recordGamePlayed(initial, {
      gameId: 'gilli-danda',
      mode: 'challenge',
      score: 620,
      bestMetricLabel: '44.2m best',
      extraAchievementIds: ['gilli_40m'],
    });

    expect(xpGained).toBeGreaterThan(100);
    expect(nextProfile.level).toBe(computeLevelFromXP(nextProfile.xp));
    expect(nextProfile.unlockedAchievements).toContain('first_match');
    expect(nextProfile.unlockedAchievements).toContain('gilli_40m');
    expect(newlyUnlocked.length).toBe(2);
    expect(nextProfile.leaderboards['gilli-danda'][0].score).toBe(620);
    expect(nextProfile.recentlyPlayed[0]).toBe('gilli-danda');
  });
});
