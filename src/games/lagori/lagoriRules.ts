export interface StonePositionLike {
  x: number;
  y: number;
  z: number;
}

export function countScatteredStones(stones: StonePositionLike[], padRadius = 0.65): number {
  let scattered = 0;
  for (const s of stones) {
    if (Math.hypot(s.x, s.z) > padRadius) {
      scattered++;
    }
  }
  return scattered;
}

export function getStartingLivesForRuleSet(ruleSet: string): number {
  return ruleSet === 'sudden-death' ? 1 : 3;
}

export function computeLagoriRoundScore(params: {
  stonesStacked: number;
  wonRound: boolean;
  timeRemainingSec: number;
  livesRemaining: number;
}): number {
  const stonePts = params.stonesStacked * 50;
  const winBonus = params.wonRound ? 300 : 0;
  const timeBonus = params.wonRound ? Math.round(Math.max(0, params.timeRemainingSec) * 4) : 0;
  const lifeBonus = params.wonRound ? params.livesRemaining * 50 : 0;
  return stonePts + winBonus + timeBonus + lifeBonus;
}
