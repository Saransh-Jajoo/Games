import React from 'react';
import { GameRegistry } from '../platform/GameRegistry';
import { GameId, GameSettings } from '../platform/types';

interface TutorialModalProps {
  gameId: GameId;
  settings: GameSettings;
  onChangeRuleSet: (ruleSetId: string) => void;
  onClose: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({
  gameId,
  settings,
  onChangeRuleSet,
  onClose,
}) => {
  const game = GameRegistry.get(gameId);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(620px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{game.title} ({game.hindiTitle})</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-stack" style={{ fontSize: 13.5, lineHeight: 1.55, color: '#f4dfd0' }}>
          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>Controls</strong>
            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
              {game.controlsSummary.map((c) => (
                <div key={c.key} style={{ fontSize: 12 }}>
                  <strong style={{ color: '#fff' }}>{c.key}:</strong> {c.action}
                </div>
              ))}
            </div>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>Configurable Regional Rule Set</strong>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              {game.ruleSets.map((rs) => (
                <button
                  key={rs.id}
                  className="btn-pill"
                  style={{
                    fontSize: 12,
                    padding: '6px 12px',
                    background: settings.regionalRuleSet === rs.id ? 'var(--saffron)' : undefined,
                  }}
                  onClick={() => onChangeRuleSet(rs.id)}
                >
                  {rs.label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              {(game.ruleSets.find((r) => r.id === settings.regionalRuleSet) ?? game.ruleSets[0]).description}
            </span>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>Origins &amp; Cultural Heritage</strong>
            <span>{game.culturalInfo.origins}</span>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>Traditional Equipment &amp; How It&apos;s Played</strong>
            <span>{game.culturalInfo.traditionalEquipment} {game.culturalInfo.howPlayed}</span>
          </div>

          <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <strong style={{ color: '#ffb800' }}>Regional Variations Across India</strong>
            <span>{game.culturalInfo.regionalVariations}</span>
          </div>

          <button className="btn-primary-game" onClick={onClose} style={{ marginTop: 6 }}>
            Ready to Play
          </button>
        </div>
      </div>
    </div>
  );
};
