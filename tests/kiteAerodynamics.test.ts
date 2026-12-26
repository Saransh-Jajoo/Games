import { describe, it, expect } from 'vitest';
import {
  computeSaggedStringPoints,
  KiteAerodynamics,
} from '../src/games/kite-flying/KiteAerodynamics';

describe('Patang KiteAerodynamics', () => {
  it('generates lift and maintains stable altitude under rooftop wind', () => {
    const aero = new KiteAerodynamics({ x: 0, y: 1.5, z: 0 }, 'standard');
    for (let i = 0; i < 120; i++) {
      aero.step(1 / 60, { steerX: 0, pitchInput: 0.4, pulling: true, releasing: false });
    }
    expect(aero.state.altitude).toBeGreaterThan(5);
    expect(aero.state.tension).toBeGreaterThan(0);
  });

  it('extends string length on Dheel (releasing) and reels in on Kheench (pulling)', () => {
    const aero = new KiteAerodynamics({ x: 0, y: 1.5, z: 0 }, 'standard');
    const initialLen = aero.state.stringLength;

    for (let i = 0; i < 30; i++) {
      aero.step(1 / 60, { steerX: 0, pitchInput: 0, pulling: false, releasing: true });
    }
    expect(aero.state.stringLength).toBeGreaterThan(initialLen + 2);

    const extendedLen = aero.state.stringLength;
    for (let i = 0; i < 30; i++) {
      aero.step(1 / 60, { steerX: 0, pitchInput: 0, pulling: true, releasing: false });
    }
    expect(aero.state.stringLength).toBeLessThan(extendedLen - 1);
  });

  it('computes catenary sagged string points with greater sag at lower tension', () => {
    const slack = computeSaggedStringPoints({ x: 0, y: 0, z: 0 }, { x: 0, y: 10, z: 15 }, 0.1, 10);
    const taut = computeSaggedStringPoints({ x: 0, y: 0, z: 0 }, { x: 0, y: 10, z: 15 }, 0.95, 10);
    expect(slack.length).toBe(11);
    expect(slack[5].y).toBeLessThan(taut[5].y);
  });
});
