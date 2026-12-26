import React, { useState } from 'react';
import { GameRegistry } from '../platform/GameRegistry';
import { GameId, GameMode } from '../platform/types';
import { PlayerProfile } from '../platform/profileStore';

interface HomeScreenProps {
  profile: PlayerProfile;
  onLaunchGame: (gameId: GameId, mode: GameMode) => void;
  onOpenMultiplayer: (gameId: GameId) => void;
  onOpenTutorial: (gameId: GameId) => void;
  onOpenSettings: () => void;
  onOpenProfile: (tab: 'avatar' | 'achievements' | 'leaderboards') => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  onLaunchGame,
  onOpenMultiplayer,
  onOpenTutorial,
  onOpenSettings,
  onOpenProfile,
}) => {
  const allGames = GameRegistry.getAll();
  const [featuredId, setFeaturedId] = useState<GameId>('gilli-danda');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const featured = GameRegistry.get(featuredId);
  const categories = ['All', ...Array.from(new Set(allGames.map((g) => g.category)))];
  const visibleGames =
    categoryFilter === 'All'
      ? allGames
      : allGames.filter((g) => g.category === categoryFilter);

  return (
    <div className="home-shell">
      <header className="home-topbar">
        <div className="brand-lockup">
          <div className="brand-emblem">KL</div>
          <div>
            <div className="brand-title">KhelLok</div>
            <div className="brand-sub">3D Multiplayer Indian Gaming Universe</div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            className="btn-pill"
            onClick={() => onOpenProfile('avatar')}
            style={{ borderColor: 'rgba(255,184,0,0.45)', color: '#ffe3b8' }}
          >
            {profile.customization.playerName} · Lv.{profile.level} ({profile.xp} XP)
          </button>
          <button className="btn-pill" onClick={() => onOpenProfile('leaderboards')}>
            Leaderboards
          </button>
          <button className="btn-pill" onClick={() => onOpenProfile('achievements')}>
            Achievements
          </button>
          <button className="btn-pill" onClick={onOpenSettings}>
            Settings
          </button>
        </div>
      </header>

      {/* Featured Interactive Hero */}
      <section className="hero-card" style={{ background: featured.gradient }}>
        <div>
          <div className="hero-badge-row">
            <span className="hero-badge">{featured.badge}</span>
            <span className="hero-badge">{featured.difficulty}</span>
            <span className="hero-badge">{featured.playersLabel}</span>
          </div>

          <h1 className="hero-title">
            {featured.title}
            <span className="hero-hindi">{featured.hindiTitle}</span>
          </h1>

          <p className="hero-desc">{featured.description}</p>

          <div className="hero-cta-row">
            {featured.modes
              .filter((m) => m.id !== 'multiplayer')
              .map((m, idx) => (
                <button
                  key={m.id}
                  className={idx === 0 ? 'btn-primary-game' : 'btn-secondary-game'}
                  onClick={() => onLaunchGame(featured.id, m.id)}
                >
                  {m.label}
                </button>
              ))}
            <button
              className="btn-peacock-game"
              onClick={() => onOpenMultiplayer(featured.id)}
            >
              2P Online Room
            </button>
            <button
              className="btn-pill"
              onClick={() => onOpenTutorial(featured.id)}
              style={{ alignSelf: 'center' }}
            >
              Lore &amp; Rules
            </button>
          </div>
        </div>

        <div className="hero-visual-panel">
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', color: '#ffe3b8', marginBottom: 10 }}>
            SELECT FEATURED WORLD
          </div>
          <div className="hero-stat-grid">
            {allGames.map((g) => (
              <button
                key={g.id}
                className="hero-stat-box"
                onClick={() => setFeaturedId(g.id)}
                style={{
                  textAlign: 'left',
                  border:
                    g.id === featuredId
                      ? '2px solid #ffb800'
                      : '1px solid rgba(255,246,229,0.16)',
                  background:
                    g.id === featuredId
                      ? 'rgba(255, 184, 0, 0.22)'
                      : 'rgba(255, 246, 229, 0.08)',
                }}
              >
                <div className="hero-stat-label">{g.hindiTitle}</div>
                <div className="hero-stat-val" style={{ fontSize: 16 }}>
                  {g.title}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Recently Played Strip (real persisted user history only) */}
      {profile.recentlyPlayed.length > 0 && (
        <div style={{ maxWidth: 1220, margin: '0 auto 22px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', color: 'var(--muted)' }}>
            RECENTLY PLAYED:
          </span>
          {profile.recentlyPlayed.map((gid) => {
            const g = GameRegistry.get(gid);
            return (
              <button
                key={gid}
                className="btn-pill"
                style={{ fontSize: 12, padding: '6px 14px' }}
                onClick={() => onLaunchGame(gid, g.modes[0].id)}
              >
                {g.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Game Discovery & Category Filter */}
      <div className="section-header" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2>Play Traditional Indian Games in 3D</h2>
          <span>All 4 worlds feature independent physics, environments, cultural lore &amp; multiplayer</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {categories.map((cat) => (
            <button
              key={cat}
              className="btn-pill"
              style={{
                padding: '6px 14px',
                fontSize: 12,
                background: categoryFilter === cat ? 'var(--saffron)' : undefined,
                borderColor: categoryFilter === cat ? 'var(--marigold)' : undefined,
              }}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <section className="games-grid">
        {visibleGames.map((game) => (
          <article key={game.id} className="game-card playable">
            <div className="game-card-banner" style={{ background: game.gradient }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="game-card-tag">{game.badge}</span>
                <span className="game-card-tag" style={{ background: 'rgba(0,0,0,0.45)' }}>
                  {game.difficulty}
                </span>
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, opacity: 0.95 }}>
                {game.hindiTitle}
              </div>
            </div>
            <div className="game-card-body">
              <h3 className="game-card-title">{game.title}</h3>
              <p className="game-card-tagline">{game.tagline}</p>
              <div className="game-card-footer">
                <span>{game.playersLabel}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn-pill"
                    style={{ padding: '6px 10px', fontSize: 11 }}
                    onClick={() => onOpenTutorial(game.id)}
                  >
                    Info
                  </button>
                  <button
                    className="btn-pill"
                    style={{
                      background: 'var(--saffron)',
                      color: '#fff',
                      padding: '6px 14px',
                      fontSize: 12,
                    }}
                    onClick={() => onLaunchGame(game.id, game.modes[0].id)}
                  >
                    Play
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};
