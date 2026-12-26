import React from 'react';
import { GilliDandaHUDState, GameplayPhase } from '../games/gilli-danda/gameplay/GameLoopController';

interface GameHUDProps {
  hud: GilliDandaHUDState;
  showControlsHint: boolean;
  onPause: () => void;
  onReset: () => void;
  onOpenTutorial: () => void;
}

const PHASE_LABELS: Record<GameplayPhase, string> = {
  positioning: 'Phase 1 · Approach Gilli',
  ready_to_lift: 'Phase 2 · Strike Tip (SPACE)',
  airborne_lift: 'Phase 3 · Midair Strike!',
  in_flight: 'Phase 4 · Measuring Shot',
  scored: 'Shot Recorded',
  challenge_complete: 'Challenge Complete',
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  showControlsHint,
  onPause,
  onReset,
  onOpenTutorial,
}) => {
  const attemptDisplay =
    hud.score.maxAttempts !== null
      ? `${Math.min(hud.score.attempts + 1, hud.score.maxAttempts)} / ${hud.score.maxAttempts}`
      : `#${hud.score.attempts + 1}`;

  const mp = hud.multiplayer;

  return (
    <div className="hud-overlay">
      {/* Top HUD Bar */}
      <div className="hud-top">
        <div className="hud-panel">
          <div className="hud-stats-row">
            {mp ? (
              <>
                <div className="hud-stat">
                  <span className="hud-stat-label">Room</span>
                  <span className="hud-stat-value accent">{mp.roomCode}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">Round</span>
                  <span className="hud-stat-value">
                    {mp.currentRound}/{mp.totalRounds}
                  </span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">{mp.myName}</span>
                  <span className="hud-stat-value accent">{mp.myScore}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">{mp.opponentName}</span>
                  <span className="hud-stat-value">{mp.opponentScore}</span>
                </div>
              </>
            ) : (
              <>
                <div className="hud-stat">
                  <span className="hud-stat-label">Attempt</span>
                  <span className="hud-stat-value">{attemptDisplay}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">Score</span>
                  <span className="hud-stat-value accent">{hud.score.totalScore}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">Best Shot</span>
                  <span className="hud-stat-value">
                    {hud.score.bestDistance.toFixed(1)}m
                  </span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">Accuracy</span>
                  <span className="hud-stat-value">{hud.score.averageAccuracy}%</span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="hud-center-stack">
          <div className="phase-pill">{PHASE_LABELS[hud.phase]}</div>
          {mp && (
            <div className="mp-scoreboard">
              <span className={`mp-turn-tag ${mp.isMyTurn ? 'mine' : 'theirs'}`}>
                {mp.matchStatus === 'waiting'
                  ? 'Waiting for Player 2'
                  : mp.isMyTurn
                  ? 'Your Turn'
                  : `${mp.opponentName}'s Turn`}
              </span>
              <span>Best: {mp.myBestDistance.toFixed(1)}m vs {mp.opponentBestDistance.toFixed(1)}m</span>
            </div>
          )}
          {(hud.phase === 'in_flight' || hud.phase === 'scored') && hud.liveDistance > 0 && (
            <div className="live-distance-chip">{hud.liveDistance.toFixed(1)} m</div>
          )}
        </div>

        <div className="hud-actions">
          <span
            className="hud-icon-btn"
            style={{ pointerEvents: 'none', opacity: 0.85 }}
          >
            {hud.fps} FPS
          </span>
          <button className="hud-icon-btn" onClick={onReset} title="Reset Attempt (R)">
            Reset (R)
          </button>
          <button className="hud-icon-btn" onClick={onOpenTutorial} title="How to Play">
            ?
          </button>
          <button className="hud-icon-btn" onClick={onPause} title="Pause Menu (Esc)">
            Pause
          </button>
        </div>
      </div>

      {/* Center Dramatic Banner */}
      {hud.bannerText && (
        <div className="hud-banner">
          <h2>{hud.bannerText}</h2>
          {hud.bannerSubtext && <p>{hud.bannerSubtext}</p>}
        </div>
      )}

      {/* Bottom Power Meter & Contextual Instructions */}
      <div className="hud-bottom">
        <div className="power-meter-wrap">
          <div className="power-meter-head">
            <span>Swing Power</span>
            <span>{Math.round(hud.swingPower * 100)}%</span>
          </div>
          <div className="power-meter-track">
            <div
              className="power-meter-fill"
              style={{ width: `${Math.round(hud.swingPower * 100)}%` }}
            />
          </div>
        </div>

        <div className="hint-bar">{hud.contextualHint}</div>
      </div>

      {showControlsHint && (
        <div className="controls-legend">
          <div><kbd>WASD</kbd> Move &nbsp; <kbd>Shift</kbd> Run</div>
          <div><kbd>RMB Drag</kbd> Rotate Camera &nbsp; <kbd>Scroll</kbd> Zoom</div>
          <div><kbd>E</kbd> Line Up Stance &nbsp; <kbd>Space</kbd> Lift Gilli</div>
          <div><kbd>Hold LMB</kbd> Charge &amp; Release Swing &nbsp; <kbd>R</kbd> Reset</div>
        </div>
      )}
    </div>
  );
};
