export interface MarbleStateLike {
  id: number;
  x: number;
  z: number;
  knockedOut: boolean;
}

export interface KanchaShotOutcome {
  newlyKnockedOutIds: number[];
  calledTargetKnockedOut: boolean;
  pointsEarned: number;
}

export const KANCHA_RING_RADIUS = 1.65;

export function isMarbleOutsideRing(x: number, z: number, ringRadius = KANCHA_RING_RADIUS): boolean {
  return Math.hypot(x, z) > ringRadius + 0.08;
}

export function evaluateKanchaShot(
  marbles: MarbleStateLike[],
  calledTargetId: number | null,
  ruleSet: string,
  ringRadius = KANCHA_RING_RADIUS
): KanchaShotOutcome {
  const newlyKnockedOutIds: number[] = [];
  let calledTargetKnockedOut = false;

  for (const m of marbles) {
    if (!m.knockedOut && isMarbleOutsideRing(m.x, m.z, ringRadius)) {
      newlyKnockedOutIds.push(m.id);
      if (calledTargetId !== null && m.id === calledTargetId) {
        calledTargetKnockedOut = true;
      }
    }
  }

  let pointsEarned = 0;
  for (const id of newlyKnockedOutIds) {
    const isCalled = calledTargetId !== null && id === calledTargetId;
    if (ruleSet === 'called-shot') {
      pointsEarned += isCalled ? 200 : 75;
    } else {
      pointsEarned += isCalled ? 150 : 100;
    }
  }

  // Multi-knockout combo bonus
  if (newlyKnockedOutIds.length >= 2) {
    pointsEarned += newlyKnockedOutIds.length * 40;
  }

  return { newlyKnockedOutIds, calledTargetKnockedOut, pointsEarned };
}
