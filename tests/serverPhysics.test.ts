import { describe, it, expect } from 'vitest';
import { ServerGilliPhysics } from '../server/physics/ServerGilliPhysics';

describe('Authoritative ServerGilliPhysics', () => {
  it('lifts the gilli into the air with upward velocity and angular spin', () => {
    const phys = new ServerGilliPhysics();
    phys.applyTipLift(0, 1);

    expect(phys.state.phase).toBe('airborne_lift');
    expect(phys.state.vy).toBeGreaterThan(5);
    expect(Math.hypot(phys.state.wx, phys.state.wy, phys.state.wz)).toBeGreaterThan(10);

    // Step 0.25s forward — gilli should be clearly airborne
    for (let i = 0; i < 15; i++) {
      phys.step(1 / 60);
    }
    expect(phys.state.y).toBeGreaterThan(0.8);
  });

  it('launches the gilli downrange on a valid midair strike and eventually settles with positive distance', () => {
    const phys = new ServerGilliPhysics();
    phys.applyTipLift(0, 1);

    // Advance to peak height (~0.35s)
    for (let i = 0; i < 22; i++) {
      phys.step(1 / 60);
    }

    const evalRes = phys.evaluateAndApplyMidairStrike({
      aimX: 0,
      aimZ: 1,
      power: 0.9,
      playerX: phys.state.x,
      playerZ: phys.state.z - 0.85,
    });

    expect(evalRes.hit).toBe(true);
    expect(phys.state.phase).toBe('in_flight');

    // Simulate until settled (max 10 seconds)
    let settled = false;
    for (let i = 0; i < 600; i++) {
      const res = phys.step(1 / 60);
      if (res.settled) {
        settled = true;
        break;
      }
    }

    expect(settled).toBe(true);
    expect(phys.getHorizontalDistance()).toBeGreaterThan(15);
  });

  it('records missedLift when the player does not strike before the gilli returns to ground', () => {
    const phys = new ServerGilliPhysics();
    phys.applyTipLift(0, 1);

    let missed = false;
    for (let i = 0; i < 240; i++) {
      const res = phys.step(1 / 60);
      if (res.settled) {
        missed = res.missedLift;
        break;
      }
    }

    expect(missed).toBe(true);
  });
});
