import React from 'react';
import { GameRegistry } from '../platform/GameRegistry';
import { UnifiedHUDState } from '../platform/types';

interface GameHUDProps {
  hud: UnifiedHUDState;
  showControlsHint: boolean;
  isMobileLayout?: boolean;
  onPause: () => void;
  onReset: () => void;
  onOpenTutorial: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  showControlsHint,
  isMobileLayout = false,
  onPause,
  onReset,
  onOpenTutorial,
}) => {
  const mp = hud.multiplayer;
  const gameMeta = GameRegistry.get(hud.gameId);

  return (
    <div className={`hud-overlay${isMobileLayout ? ' mobile-layout' : ''}`}>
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
                  <span className="hud-stat-label">Progress</span>
                  <span className="hud-stat-value">{hud.attemptLabel}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">Score</span>
                  <span className="hud-stat-value accent">{hud.score}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">{hud.primaryMetricLabel}</span>
                  <span className="hud-stat-value">{hud.primaryMetricValue}</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-stat-label">{hud.secondaryMetricLabel}</span>
                  <span className="hud-stat-value">{hud.secondaryMetricValue}</span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="hud-center-stack">
          <div className="phase-pill">{hud.phaseLabel}</div>
          {hud.timerSeconds !== null && (
            <div className="live-distance-chip">{hud.timerSeconds}s</div>
          )}
          {mp && (
            <div className="mp-scoreboard">
              <span className={`mp-turn-tag ${mp.isMyTurn ? 'mine' : 'theirs'}`}>
                {mp.matchStatus === 'waiting'
                  ? 'Waiting for Player 2'
                  : mp.isMyTurn
                  ? 'Your Turn'
                  : `${mp.opponentName}'s Turn`}
              </span>
              <span>
                Best: {mp.myBestMetric.toFixed(1)}{mp.metricUnit} vs {mp.opponentBestMetric.toFixed(1)}{mp.metricUnit}
              </span>
            </div>
          )}
        </div>

        <div className="hud-actions">
          <span className="hud-icon-btn hud-fps-pill" style={{ pointerEvents: 'none', opacity: 0.85 }}>
            {hud.fps} FPS
          </span>
          <button className="hud-icon-btn" onClick={onReset} title="Reset (R)">
            Reset
          </button>
          <button className="hud-icon-btn" onClick={onOpenTutorial} title="Rules & Cultural Info">
            ?
          </button>
          <button className="hud-icon-btn" onClick={onPause} title="Pause (Esc)">
            Pause
          </button>
        </div>
      </div>

      {hud.liveBanner && (
        <div className="hud-banner">
          <h2>{hud.liveBanner}</h2>
          {hud.bannerSubtext && <p>{hud.bannerSubtext}</p>}
        </div>
      )}

      <div className="hud-bottom">
        <div className="power-meter-wrap">
          <div className="power-meter-head">
            <span>{hud.powerLabel}</span>
            <span>{Math.round(hud.powerRatio * 100)}%</span>
          </div>
          <div className="power-meter-track">
            <div
              className="power-meter-fill"
              style={{ width: `${Math.round(hud.powerRatio * 100)}%` }}
            />
          </div>
        </div>

        <div className="hint-bar">{hud.contextualHint}</div>
      </div>

      {showControlsHint && (
        <div className="controls-legend">
          {gameMeta.controlsSummary.slice(0, 4).map((c) => (
            <div key={c.key}>
              <kbd>{c.key}</kbd> {c.action}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
