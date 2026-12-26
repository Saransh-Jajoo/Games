import React from 'react';
import { ScoreSummary } from '../games/gilli-danda/gameplay/ScoringSystem';
import { MultiplayerHUDInfo } from '../games/gilli-danda/gameplay/GameLoopController';

interface ChallengeSummaryModalProps {
  score: ScoreSummary;
  multiplayer: MultiplayerHUDInfo | null;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

export const ChallengeSummaryModal: React.FC<ChallengeSummaryModalProps> = ({
  score,
  multiplayer,
  onPlayAgain,
  onBackHome,
}) => {
  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <h2>
            {multiplayer ? 'Match Complete!' : '5-Shot Challenge Complete!'}
          </h2>
        </div>

        {multiplayer ? (
          <div className="modal-stack">
            <div className="room-code-display">
              <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#ffe3b8' }}>
                Winner
              </div>
              <div className="room-code-value" style={{ letterSpacing: '0.04em', fontSize: 32 }}>
                {multiplayer.winnerName || 'Match Over'}
              </div>
            </div>
            <div className="shot-list">
              <div className="shot-row">
                <strong>{multiplayer.myName} (You)</strong>
                <span>
                  {multiplayer.myScore} pts · Best {multiplayer.myBestDistance.toFixed(1)}m
                </span>
              </div>
              <div className="shot-row">
                <strong>{multiplayer.opponentName}</strong>
                <span>
                  {multiplayer.opponentScore} pts · Best {multiplayer.opponentBestDistance.toFixed(1)}m
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="hero-stat-grid" style={{ marginBottom: 14 }}>
              <div className="hero-stat-box">
                <div className="hero-stat-label">Total Score</div>
                <div className="hero-stat-val" style={{ color: 'var(--marigold)' }}>
                  {score.totalScore} pts
                </div>
              </div>
              <div className="hero-stat-box">
                <div className="hero-stat-label">Best Distance</div>
                <div className="hero-stat-val">{score.bestDistance.toFixed(1)} m</div>
              </div>
              <div className="hero-stat-box">
                <div className="hero-stat-label">Average Accuracy</div>
                <div className="hero-stat-val">{score.averageAccuracy}%</div>
              </div>
              <div className="hero-stat-box">
                <div className="hero-stat-label">Shots Taken</div>
                <div className="hero-stat-val">{score.attempts}</div>
              </div>
            </div>

            <div className="shot-list">
              {score.shots.map((s) => (
                <div key={s.attemptNumber} className="shot-row">
                  <span>Shot #{s.attemptNumber}</span>
                  <span>
                    {s.distanceMeters.toFixed(1)}m ·{' '}
                    <strong style={{ color: 'var(--marigold)' }}>{s.accuracyRating.toUpperCase()}</strong>
                  </span>
                  <strong>+{s.points} pts</strong>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="modal-stack" style={{ marginTop: 12 }}>
          <button className="btn-primary-game" onClick={onPlayAgain}>
            Play Again
          </button>
          <button className="btn-secondary-game" onClick={onBackHome}>
            Back to DesiPlay Home
          </button>
        </div>
      </div>
    </div>
  );
};
