import React from 'react';
import { GameSettings, GraphicsQuality } from '../platform/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const qualities: GraphicsQuality[] = ['low', 'medium', 'high'];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>KhelLok Settings</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-stack">
          <div className="setting-row">
            <label>Graphics &amp; Shadow Preset</label>
            <div className="segmented">
              {qualities.map((q) => (
                <button
                  key={q}
                  className={settings.shadowQuality === q ? 'active' : ''}
                  onClick={() => onChange({ ...settings, shadowQuality: q })}
                >
                  {q.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <label>Sound Effects</label>
            <div className="segmented">
              <button
                className={settings.soundEnabled ? 'active' : ''}
                onClick={() => onChange({ ...settings, soundEnabled: true })}
              >
                ON
              </button>
              <button
                className={!settings.soundEnabled ? 'active' : ''}
                onClick={() => onChange({ ...settings, soundEnabled: false })}
              >
                OFF
              </button>
            </div>
          </div>

          <div className="setting-row">
            <label>Wind &amp; World Ambience</label>
            <div className="segmented">
              <button
                className={settings.ambienceEnabled ? 'active' : ''}
                onClick={() => onChange({ ...settings, ambienceEnabled: true })}
              >
                ON
              </button>
              <button
                className={!settings.ambienceEnabled ? 'active' : ''}
                onClick={() => onChange({ ...settings, ambienceEnabled: false })}
              >
                OFF
              </button>
            </div>
          </div>

          <div className="setting-row">
            <label>Volume ({Math.round(settings.soundVolume * 100)}%)</label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume}
              onChange={(e) => onChange({ ...settings, soundVolume: Number(e.target.value) })}
            />
          </div>

          <div className="setting-row">
            <label>Camera Sensitivity ({settings.cameraSensitivity.toFixed(1)}x)</label>
            <input
              type="range"
              min={0.3}
              max={2.0}
              step={0.1}
              value={settings.cameraSensitivity}
              onChange={(e) => onChange({ ...settings, cameraSensitivity: Number(e.target.value) })}
            />
          </div>

          <div className="setting-row">
            <label>Mobile Touch Controls</label>
            <div className="segmented">
              {(['auto', 'always', 'off'] as const).map((m) => (
                <button
                  key={m}
                  className={settings.mobileControlsMode === m ? 'active' : ''}
                  onClick={() => onChange({ ...settings, mobileControlsMode: m })}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <button className="btn-primary-game" onClick={onClose} style={{ marginTop: 8 }}>
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
