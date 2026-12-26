import React from 'react';
import { GameRegistry } from '../platform/GameRegistry';
import { GameId } from '../platform/types';

interface PauseMenuProps {
  gameId: GameId;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
  onExitToHome: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  gameId,
  onResume,
  onRestart,
  onOpenSettings,
  onOpenTutorial,
  onExitToHome,
}) => {
  const game = GameRegistry.get(gameId);

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2>{game.title} Paused</h2>
          <button className="modal-close" onClick={onResume}>
            ✕
          </button>
        </div>

        <div className="modal-stack">
          <button className="btn-primary-game" onClick={onResume}>
            Resume {game.title}
          </button>
          <button className="btn-secondary-game" onClick={onRestart}>
            Restart Round
          </button>
          <button className="btn-secondary-game" onClick={onOpenTutorial}>
            {game.title} Rules &amp; Lore
          </button>
          <button className="btn-secondary-game" onClick={onOpenSettings}>
            Settings
          </button>
          <button
            className="btn-pill"
            style={{ padding: '12px', color: '#ff8787' }}
            onClick={onExitToHome}
          >
            Back to KhelLok Home
          </button>
        </div>
      </div>
    </div>
  );
};
