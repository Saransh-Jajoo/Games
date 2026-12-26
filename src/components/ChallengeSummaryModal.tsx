import React from 'react';
import { UnifiedHUDState } from '../platform/types';

interface ChallengeSummaryModalProps {
  hud: UnifiedHUDState;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

export const ChallengeSummaryModal: React.FC<ChallengeSummaryModalProps> = ({
  hud,
  onPlayAgain,
  onBackHome,
}) => {
  const mp = hud.multiplayer;

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <h2>{hud.matchSummaryTitle}</h2>
        </div>

        {mp ? (
          <div className="modal-stack">
            <div className="room-code-display">
              <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#ffe3b8' }}>
                Match Winner
              </div>
              <div className="room-code-value" style={{ letterSpacing: '0.04em', fontSize: 32 }}>
                {mp.winnerName || 'Match Over'}
              </div>
            </div>
            <div className="shot-list">
              <div className="shot-row">
                <strong>{mp.myName} (You)</strong>
                <span>{mp.myScore} pts</span>
              </div>
              <div className="shot-row">
                <strong>{mp.opponentName}</strong>
                <span>{mp.opponentScore} pts</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="shot-list">
            {hud.matchSummaryRows.map((row, idx) => (
              <div key={idx} className="shot-row">
                <span>{row.label}</span>
                <strong style={{ color: row.highlight ? 'var(--marigold)' : '#fff' }}>
                  {row.value}
                </strong>
              </div>
            ))}
            <div className="shot-row" style={{ border: '1px solid var(--emerald)' }}>
              <span>KhelLok XP Earned</span>
              <strong style={{ color: 'var(--emerald)' }}>+{hud.xpEarned} XP</strong>
            </div>
          </div>
        )}

        <div className="modal-stack" style={{ marginTop: 12 }}>
          <button className="btn-primary-game" onClick={onPlayAgain}>
            Play Again
          </button>
          <button className="btn-secondary-game" onClick={onBackHome}>
            Back to KhelLok Home
          </button>
        </div>
      </div>
    </div>
  );
};
