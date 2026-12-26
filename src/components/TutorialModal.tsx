import React from 'react';

interface TutorialModalProps {
  onClose: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>How to Play Gilli Danda</h2>
          <button className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-stack" style={{ fontSize: 14, lineHeight: 1.55, color: '#f4dfd0' }}>
          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>1. Position &amp; Line Up</strong>
            <span>
              Walk up to the glowing wooden Gilli using <b>WASD</b> (hold <b>Shift</b> to run), or press <b>E</b> to snap into a clean batting stance facing the distance markers.
            </span>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>2. Flip the Gilli (Tip Strike)</strong>
            <span>
              When within range, press <b>Space</b> (or tap <b>LIFT</b> on mobile). Your danda taps the tapered end of the gilli, flipping it spinning into the air.
            </span>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>3. Midair Strike</strong>
            <span>
              While the gilli is airborne, <b>Hold Left Mouse Button</b> to charge your swing power and <b>Release</b> right as it passes your strike zone! Timing, aim direction (<b>Right-Click Drag</b> camera), and contact accuracy control trajectory and distance.
            </span>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>4. Simplified Distance Scoring</strong>
            <span>
              Distance is measured horizontally in meters from the strike circle. You earn <b>10 pts/m</b> plus accuracy bonuses (Perfect / Good / Glancing) and a corridor bonus for landing inside the chalk lines.
              <br />
              <em style={{ opacity: 0.78, fontSize: 12 }}>
                Note: This prototype uses a simplified distance-based scoring system and does not claim to cover every regional variation of traditional Gilli Danda.
              </em>
            </span>
          </div>

          <button className="btn-primary-game" onClick={onClose} style={{ marginTop: 6 }}>
            Got It — Let&apos;s Play!
          </button>
        </div>
      </div>
    </div>
  );
};
