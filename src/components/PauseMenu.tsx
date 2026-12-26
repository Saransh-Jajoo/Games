import React from 'react';

interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
  onExitToHome: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  onResume,
  onRestart,
  onOpenSettings,
  onOpenTutorial,
  onExitToHome,
}) => {
  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2>Game Paused</h2>
          <button className="modal-close" onClick={onResume}>
            ✕
          </button>
        </div>

        <div className="modal-stack">
          <button className="btn-primary-game" onClick={onResume}>
            Resume Match
          </button>
          <button className="btn-secondary-game" onClick={onRestart}>
            Restart Challenge
          </button>
          <button className="btn-secondary-game" onClick={onOpenTutorial}>
            How to Play
          </button>
          <button className="btn-secondary-game" onClick={onOpenSettings}>
            Settings
          </button>
          <button
            className="btn-pill"
            style={{ padding: '12px', color: '#ff8787' }}
            onClick={onExitToHome}
          >
            Back to DesiPlay Home
          </button>
        </div>
      </div>
    </div>
  );
};
