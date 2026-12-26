import React, { useState } from 'react';
import {
  ACHIEVEMENTS,
  PlayerProfile,
} from '../platform/profileStore';
import { GameRegistry } from '../platform/GameRegistry';
import { CharacterCustomization, GameId, HeadgearStyle } from '../platform/types';

interface ProfileModalProps {
  profile: PlayerProfile;
  initialTab: 'avatar' | 'achievements' | 'leaderboards';
  onUpdateCustomization: (next: CharacterCustomization) => void;
  onClose: () => void;
}

const KURTA_COLORS = ['#F2701E', '#0E7490', '#DC2626', '#16A34A', '#7C3AED', '#D97706'];
const ACCENT_COLORS = ['#FACC15', '#FFF6E5', '#38BDF8', '#FB7185', '#34D399'];
const HEADGEARS: Array<{ id: HeadgearStyle; label: string }> = [
  { id: 'headband', label: 'Headband' },
  { id: 'turban', label: 'Pagdi (Turban)' },
  { id: 'cap', label: 'Cap' },
  { id: 'none', label: 'None' },
];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  initialTab,
  onUpdateCustomization,
  onClose,
}) => {
  const [tab, setTab] = useState<'avatar' | 'achievements' | 'leaderboards'>(initialTab);
  const [boardGame, setBoardGame] = useState<GameId>('gilli-danda');
  const c = profile.customization;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(640px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>KhelLok Profile · Lv.{profile.level}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="segmented" style={{ marginBottom: 18 }}>
          <button className={tab === 'avatar' ? 'active' : ''} onClick={() => setTab('avatar')}>
            Avatar Customizer
          </button>
          <button className={tab === 'achievements' ? 'active' : ''} onClick={() => setTab('achievements')}>
            Achievements ({profile.unlockedAchievements.length}/{ACHIEVEMENTS.length})
          </button>
          <button className={tab === 'leaderboards' ? 'active' : ''} onClick={() => setTab('leaderboards')}>
            Leaderboards
          </button>
        </div>

        {tab === 'avatar' && (
          <div className="modal-stack">
            <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <label>Player Display Name</label>
              <input
                className="text-input"
                maxLength={16}
                value={c.playerName}
                onChange={(e) => onUpdateCustomization({ ...c, playerName: e.target.value })}
              />
            </div>

            <div className="setting-row">
              <label>Kurta Color</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {KURTA_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => onUpdateCustomization({ ...c, kurtaColor: hex })}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: hex,
                      border: c.kurtaColor === hex ? '3px solid #fff' : '2px solid transparent',
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="setting-row">
              <label>Trim &amp; Sash Color</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {ACCENT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => onUpdateCustomization({ ...c, accentColor: hex })}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: hex,
                      border: c.accentColor === hex ? '3px solid #fff' : '2px solid transparent',
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="setting-row">
              <label>Headgear</label>
              <div className="segmented">
                {HEADGEARS.map((h) => (
                  <button
                    key={h.id}
                    className={c.headgear === h.id ? 'active' : ''}
                    onClick={() => onUpdateCustomization({ ...c, headgear: h.id })}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Cosmetic appearance applies immediately across all four 3D worlds without altering gameplay hitboxes.
            </div>
          </div>
        )}

        {tab === 'achievements' && (
          <div className="shot-list">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = profile.unlockedAchievements.includes(a.id);
              return (
                <div
                  key={a.id}
                  className="shot-row"
                  style={{ opacity: unlocked ? 1 : 0.55, border: unlocked ? '1px solid var(--marigold)' : undefined }}
                >
                  <div>
                    <strong>{a.icon} {a.title}</strong>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{a.description}</div>
                  </div>
                  <span style={{ color: unlocked ? 'var(--emerald)' : 'var(--muted)', fontWeight: 700, fontSize: 12 }}>
                    {unlocked ? 'UNLOCKED' : `+${a.xpReward} XP`}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'leaderboards' && (
          <div className="modal-stack">
            <div className="segmented">
              {GameRegistry.getAll().map((g) => (
                <button
                  key={g.id}
                  className={boardGame === g.id ? 'active' : ''}
                  onClick={() => setBoardGame(g.id)}
                >
                  {g.title.split(' ')[0]}
                </button>
              ))}
            </div>

            <div className="shot-list">
              {(profile.leaderboards[boardGame] ?? []).length === 0 ? (
                <div className="shot-row" style={{ opacity: 0.7 }}>
                  <span>No completed matches yet for {GameRegistry.get(boardGame).title}. Play a challenge to set your record!</span>
                </div>
              ) : (
                profile.leaderboards[boardGame].map((entry, idx) => (
                  <div key={`${entry.date}_${idx}`} className="shot-row">
                    <span>
                      <strong>#{idx + 1}</strong> {entry.playerName} · {entry.metricLabel}
                    </span>
                    <strong style={{ color: 'var(--marigold)' }}>{entry.score} pts</strong>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
