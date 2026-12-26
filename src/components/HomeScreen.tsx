import React from 'react';
import { GameRegistry } from '../platform/GameRegistry';
import { GameMode } from '../platform/types';

interface HomeScreenProps {
  onPlaySinglePlayer: (mode: Extract<GameMode, 'practice' | 'challenge'>) => void;
  onOpenMultiplayer: () => void;
  onOpenTutorial: () => void;
  onOpenSettings: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onPlaySinglePlayer,
  onOpenMultiplayer,
  onOpenTutorial,
  onOpenSettings,
}) => {
  const games = GameRegistry.getAll();

  return (
    <div className="home-shell">
      <header className="home-topbar">
        <div className="brand-lockup">
          <div className="brand-emblem">DP</div>
          <div>
            <div className="brand-title">DesiPlay</div>
            <div className="brand-sub">3D Traditional Indian Gaming Platform</div>
          </div>
        </div>

        <div className="topbar-actions">
          <button className="btn-pill" onClick={onOpenTutorial}>
            How to Play
          </button>
          <button className="btn-pill" onClick={onOpenSettings}>
            Settings
          </button>
        </div>
      </header>

      <section className="hero-card">
        <div>
          <div className="hero-badge-row">
            <span className="hero-badge">Featured 3D Sport</span>
            <span className="hero-badge">Havok Physics Engine</span>
            <span className="hero-badge">1–2 Players</span>
          </div>

          <h1 className="hero-title">
            Gilli Danda
            <span className="hero-hindi">गिल्ली डंडा</span>
          </h1>

          <p className="hero-desc">
            Step onto the sunlit village maidan. Strike the tapered tip of the wooden gilli to flip it skyward, charge your danda swing, and smash it midair for maximum distance.
          </p>

          <div className="hero-cta-row">
            <button
              className="btn-primary-game"
              onClick={() => onPlaySinglePlayer('practice')}
            >
              Play Gilli Danda
            </button>
            <button
              className="btn-secondary-game"
              onClick={() => onPlaySinglePlayer('challenge')}
            >
              5-Shot Challenge
            </button>
            <button className="btn-peacock-game" onClick={onOpenMultiplayer}>
              2P Multiplayer
            </button>
          </div>
        </div>

        <div className="hero-visual-panel">
          <div className="hero-stat-grid">
            <div className="hero-stat-box">
              <div className="hero-stat-label">Physics</div>
              <div className="hero-stat-val">Real Havok 3D</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-label">Single Player</div>
              <div className="hero-stat-val">Practice &amp; 5-Shot</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-label">Multiplayer</div>
              <div className="hero-stat-val">Colyseus 2P Rooms</div>
            </div>
            <div className="hero-stat-box">
              <div className="hero-stat-label">Controls</div>
              <div className="hero-stat-val">Desktop &amp; Mobile</div>
            </div>
          </div>
        </div>
      </section>

      <div className="section-header">
        <h2>Explore Traditional Indian Games</h2>
        <span>Built on modular DesiPlay 3D platform</span>
      </div>

      <section className="games-grid">
        {games.map((game) => {
          const isPlayable = game.status === 'playable';
          return (
            <article
              key={game.id}
              className={`game-card ${isPlayable ? 'playable' : ''}`}
            >
              <div
                className="game-card-banner"
                style={{ background: game.gradient }}
              >
                <span className="game-card-tag">{game.badge}</span>
                <div style={{ fontSize: 18, fontWeight: 700, opacity: 0.92 }}>
                  {game.hindiTitle}
                </div>
              </div>
              <div className="game-card-body">
                <h3 className="game-card-title">{game.title}</h3>
                <p className="game-card-tagline">{game.tagline}</p>
                <div className="game-card-footer">
                  <span>{game.playersLabel}</span>
                  {isPlayable ? (
                    <button
                      className="btn-pill"
                      style={{
                        background: 'var(--saffron)',
                        color: '#fff',
                        padding: '6px 14px',
                        fontSize: 12,
                      }}
                      onClick={() => onPlaySinglePlayer('practice')}
                    >
                      Play Now
                    </button>
                  ) : (
                    <span style={{ opacity: 0.65 }}>{game.category}</span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
};
