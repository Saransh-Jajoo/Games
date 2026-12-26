import { GameMode } from '../../../platform/types';
import {
  ScoreSummary,
  ScoreTracker,
  ShotAccuracyRating,
  ShotRecord,
} from './ScoringSystem';

export type GameplayPhase =
  | 'positioning'
  | 'ready_to_lift'
  | 'airborne_lift'
  | 'in_flight'
  | 'scored'
  | 'challenge_complete';

export interface MultiplayerHUDInfo {
  roomCode: string;
  myPlayerId: string;
  myName: string;
  opponentName: string;
  isMyTurn: boolean;
  myScore: number;
  opponentScore: number;
  myBestDistance: number;
  opponentBestDistance: number;
  currentRound: number;
  totalRounds: number;
  matchStatus: 'waiting' | 'playing' | 'finished';
  winnerName: string;
  opponentDisconnected: boolean;
}

export interface GilliDandaHUDState {
  mode: GameMode;
  phase: GameplayPhase;
  withinInteractRange: boolean;
  swingPower: number; // 0..1
  isCharging: boolean;
  liveDistance: number;
  lastShot: ShotRecord | null;
  score: ScoreSummary;
  bannerText: string | null;
  bannerSubtext: string | null;
  contextualHint: string;
  fps: number;
  multiplayer: MultiplayerHUDInfo | null;
}

export class GameLoopController {
  public phase: GameplayPhase = 'positioning';
  public readonly tracker: ScoreTracker;
  public readonly mode: GameMode;

  private lastShot: ShotRecord | null = null;
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private autoResetTimer = 0;

  constructor(mode: GameMode) {
    this.mode = mode;
    this.tracker = new ScoreTracker(mode === 'challenge' ? 5 : null);
  }

  public setPhase(phase: GameplayPhase): void {
    this.phase = phase;
  }

  public updateProximity(withinRange: boolean): void {
    if (this.phase === 'positioning' && withinRange) {
      this.phase = 'ready_to_lift';
    } else if (this.phase === 'ready_to_lift' && !withinRange) {
      this.phase = 'positioning';
    }
  }

  public onLiftStarted(): void {
    this.phase = 'airborne_lift';
    this.showBanner('FLIPPED!', 'Hold & release Left Click to strike midair!', 1.2);
  }

  public onMidairHit(rating: ShotAccuracyRating): void {
    this.phase = 'in_flight';
    const label =
      rating === 'perfect'
        ? 'PERFECT STRIKE!'
        : rating === 'good'
        ? 'GREAT HIT!'
        : 'GLANCING HIT!';
    this.showBanner(label, 'Tracking shot distance...', 1.4);
  }

  public onShotSettled(params: {
    distanceMeters: number;
    accuracyRating: ShotAccuracyRating;
    accuracyPercent: number;
    powerUsed: number;
    inCorridor: boolean;
  }): ShotRecord {
    const prevBest = this.tracker.getSummary().bestDistance;
    const record = this.tracker.recordShot(params);
    this.lastShot = record;

    const summary = this.tracker.getSummary();
    if (summary.isComplete) {
      this.phase = 'challenge_complete';
      this.showBanner(
        'CHALLENGE COMPLETE!',
        `Final Score: ${summary.totalScore} pts · Best: ${summary.bestDistance.toFixed(1)}m`,
        4.0
      );
      this.autoResetTimer = 0;
    } else {
      this.phase = 'scored';
      const isNewBest = record.distanceMeters > prevBest && record.distanceMeters > 0.5;
      if (record.accuracyRating === 'miss') {
        this.showBanner('MISSED MIDAIR!', 'Press R or wait to try again', 2.2);
      } else {
        this.showBanner(
          `${record.distanceMeters.toFixed(1)}m${isNewBest ? ' · NEW BEST!' : ''}`,
          `+${record.points} pts (${record.accuracyRating.toUpperCase()})`,
          2.4
        );
      }
      this.autoResetTimer = 2.6;
    }

    return record;
  }

  public tickTimers(dt: number): { shouldAutoReset: boolean } {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    if (this.autoResetTimer > 0) {
      this.autoResetTimer -= dt;
      if (this.autoResetTimer <= 0 && this.phase === 'scored') {
        return { shouldAutoReset: true };
      }
    }
    return { shouldAutoReset: false };
  }

  public resetAttempt(): void {
    this.phase = 'positioning';
    this.autoResetTimer = 0;
  }

  public restartAll(): void {
    this.tracker.reset();
    this.lastShot = null;
    this.phase = 'positioning';
    this.autoResetTimer = 0;
    this.showBanner(
      this.mode === 'challenge' ? '5-SHOT CHALLENGE' : 'PRACTICE MODE',
      'Approach the gilli and press SPACE to lift!',
      2.2
    );
  }

  public showBanner(title: string, subtext: string, duration: number): void {
    this.bannerText = title;
    this.bannerSubtext = subtext;
    this.bannerTimer = duration;
  }

  public getContextualHint(isMyTurn = true): string {
    if (!isMyTurn) {
      return 'Opponent is taking their turn — watch their shot!';
    }
    switch (this.phase) {
      case 'positioning':
        return 'Walk up to the glowing Gilli (WASD) or press E to line up.';
      case 'ready_to_lift':
        return 'Press SPACE to strike the tip and flip the Gilli into the air!';
      case 'airborne_lift':
        return 'Gilli is airborne! Hold & release LEFT CLICK to smash it midair!';
      case 'in_flight':
        return 'Soaring across the maidan! Tracking landing distance...';
      case 'scored':
        return 'Shot recorded! Press R for immediate next attempt.';
      case 'challenge_complete':
        return 'Challenge finished! Review your scorecard or play again.';
    }
  }

  public buildHUDState(params: {
    withinInteractRange: boolean;
    swingPower: number;
    isCharging: boolean;
    liveDistance: number;
    fps: number;
    multiplayer: MultiplayerHUDInfo | null;
  }): GilliDandaHUDState {
    const isMyTurn = params.multiplayer ? params.multiplayer.isMyTurn : true;
    return {
      mode: this.mode,
      phase: this.phase,
      withinInteractRange: params.withinInteractRange,
      swingPower: params.swingPower,
      isCharging: params.isCharging,
      liveDistance: params.liveDistance,
      lastShot: this.lastShot,
      score: this.tracker.getSummary(),
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      contextualHint: this.getContextualHint(isMyTurn),
      fps: params.fps,
      multiplayer: params.multiplayer,
    };
  }
}
