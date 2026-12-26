import { describe, it, expect } from 'vitest';
import { GameLoopController } from '../src/games/gilli-danda/gameplay/GameLoopController';

describe('Gilli Danda GameLoopController', () => {
  it('transitions through positioning -> ready_to_lift -> airborne_lift -> in_flight -> scored -> reset', () => {
    const loop = new GameLoopController('practice');
    expect(loop.phase).toBe('positioning');

    loop.updateProximity(true);
    expect(loop.phase).toBe('ready_to_lift');

    loop.onLiftStarted();
    expect(loop.phase).toBe('airborne_lift');

    loop.onMidairHit('perfect');
    expect(loop.phase).toBe('in_flight');

    const record = loop.onShotSettled({
      distanceMeters: 41.5,
      accuracyRating: 'perfect',
      accuracyPercent: 95,
      powerUsed: 0.9,
      inCorridor: true,
    });

    expect(record.points).toBe(415 + 50 + 20);
    expect(loop.phase).toBe('scored');

    // Auto-reset after timer elapses
    const res = loop.tickTimers(3.0);
    expect(res.shouldAutoReset).toBe(true);

    loop.resetAttempt();
    expect(loop.phase).toBe('positioning');
  });

  it('completes a 5-shot challenge after 5 recorded attempts and supports restart', () => {
    const loop = new GameLoopController('challenge');
    for (let i = 0; i < 5; i++) {
      loop.onLiftStarted();
      loop.onMidairHit('good');
      loop.onShotSettled({
        distanceMeters: 20 + i * 2,
        accuracyRating: 'good',
        accuracyPercent: 75,
        powerUsed: 0.8,
        inCorridor: true,
      });
    }

    expect(loop.phase).toBe('challenge_complete');
    expect(loop.tracker.getSummary().isComplete).toBe(true);

    loop.restartAll();
    expect(loop.phase).toBe('positioning');
    expect(loop.tracker.getSummary().attempts).toBe(0);
  });
});
