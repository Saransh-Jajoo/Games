import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CharacterCustomization,
  DEFAULT_GAME_SETTINGS,
  GameId,
  GameMode,
  GameSettings,
  IGameInstance,
  UnifiedHUDState,
} from './platform/types';
import { GameRegistry } from './platform/GameRegistry';
import { gameLauncher } from './platform/GameLauncher';
import {
  loadProfile,
  PlayerProfile,
  recordGamePlayed,
  saveProfile,
} from './platform/profileStore';
import { GilliDandaGame } from './games/gilli-danda/GilliDandaGame';
import { KanchaGame } from './games/kancha/KanchaGame';
import { LagoriGame } from './games/lagori/LagoriGame';
import { KiteFlyingGame } from './games/kite-flying/KiteFlyingGame';
import { InputManager } from './engine/InputManager';
import { MultiplayerClient } from './multiplayer/MultiplayerClient';
import { HomeScreen } from './components/HomeScreen';
import { GameHUD } from './components/GameHUD';
import { PauseMenu } from './components/PauseMenu';
import { TutorialModal } from './components/TutorialModal';
import { SettingsModal } from './components/SettingsModal';
import { ChallengeSummaryModal } from './components/ChallengeSummaryModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { ProfileModal } from './components/ProfileModal';
import { MobileControls } from './components/MobileControls';

type ScreenView = 'home' | 'playing';
type ActiveKhelLokGame = IGameInstance & { getInputManager(): InputManager };

const SETTINGS_STORAGE_KEY = 'khellok_settings_v1';

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_SETTINGS;
    return { ...DEFAULT_GAME_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

export const App: React.FC = () => {
  const [screen, setScreen] = useState<ScreenView>('home');
  const [activeGameId, setActiveGameId] = useState<GameId>('gilli-danda');
  const [gameMode, setGameMode] = useState<GameMode>('practice');
  const [settings, setSettings] = useState<GameSettings>(loadSavedSettings);
  const [profile, setProfile] = useState<PlayerProfile>(loadProfile);
  const [hud, setHud] = useState<UnifiedHUDState | null>(null);
  const [isLoading3D, setIsLoading3D] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [tutorialGameId, setTutorialGameId] = useState<GameId | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [mpLobbyGameId, setMpLobbyGameId] = useState<GameId | null>(null);
  const [profileTab, setProfileTab] = useState<'avatar' | 'achievements' | 'leaderboards' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeGameRef = useRef<ActiveKhelLokGame | null>(null);
  const mpClient = useMemo(() => new MultiplayerClient(), []);

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    const detect = () => {
      const coarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      setIsTouchDevice(
        coarse || 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 820
      );
    };
    detect();
    window.addEventListener('resize', detect);
    return () => window.removeEventListener('resize', detect);
  }, []);

  const showMobileControls =
    settings.mobileControlsMode === 'always' ||
    (settings.mobileControlsMode === 'auto' && isTouchDevice);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    activeGameRef.current?.applySettings(next);
  }, []);

  const handleCustomizationChange = useCallback((nextCust: CharacterCustomization) => {
    setProfile((prev) => {
      const updated = { ...prev, customization: nextCust };
      saveProfile(updated);
      return updated;
    });
  }, []);

  const launchGame = useCallback((gameId: GameId, mode: GameMode) => {
    setActiveGameId(gameId);
    setGameMode(mode);
    setHud(null);
    setLoadError(null);
    setIsPaused(false);
    setMpLobbyGameId(null);
    setScreen('playing');
  }, []);

  const exitToHome = useCallback(() => {
    gameLauncher.stopCurrent();
    activeGameRef.current = null;
    mpClient.leave();
    setHud(null);
    setIsPaused(false);
    setScreen('home');
  }, [mpClient]);

  // Dynamically load ONLY the selected game world on demand and dispose on exit
  useEffect(() => {
    if (screen !== 'playing' || !canvasRef.current) return;

    let cancelled = false;
    setIsLoading3D(true);
    setLoadError(null);

    const commonOpts = {
      canvas: canvasRef.current,
      mode: gameMode,
      settings,
      customization: profile.customization,
      multiplayerClient: gameMode === 'multiplayer' ? mpClient : null,
      onHUDUpdate: (nextHud: UnifiedHUDState) => {
        if (!cancelled) setHud(nextHud);
      },
      onPauseRequested: () => {
        if (!cancelled) {
          setIsPaused((prev) => {
            const next = !prev;
            if (next) activeGameRef.current?.pause();
            else activeGameRef.current?.resume();
            return next;
          });
        }
      },
      onMatchFinished: (result: {
        score: number;
        bestMetricLabel: string;
        extraAchievementIds: string[];
      }) => {
        if (cancelled) return;
        setProfile((prev) => {
          const { nextProfile } = recordGamePlayed(prev, {
            gameId: activeGameId,
            mode: gameMode,
            score: result.score,
            bestMetricLabel: result.bestMetricLabel,
            extraAchievementIds: result.extraAchievementIds,
          });
          return nextProfile;
        });
      },
    };

    let instance: ActiveKhelLokGame;
    switch (activeGameId) {
      case 'gilli-danda':
        instance = new GilliDandaGame(commonOpts);
        break;
      case 'kancha':
        instance = new KanchaGame(commonOpts);
        break;
      case 'lagori':
        instance = new LagoriGame(commonOpts);
        break;
      case 'kite-flying':
        instance = new KiteFlyingGame(commonOpts);
        break;
    }

    activeGameRef.current = instance;

    gameLauncher
      .launch(activeGameId, instance)
      .then(() => {
        if (!cancelled) setIsLoading3D(false);
      })
      .catch((err) => {
        console.error(`[KhelLok] Failed to initialize ${activeGameId}:`, err);
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to initialize 3D game.');
          setIsLoading3D(false);
        }
      });

    return () => {
      cancelled = true;
      gameLauncher.stopCurrent();
      activeGameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activeGameId, gameMode]);

  const handlePause = () => {
    setIsPaused(true);
    activeGameRef.current?.pause();
  };

  const handleResume = () => {
    setIsPaused(false);
    activeGameRef.current?.resume();
  };

  const handleResetAttempt = () => {
    activeGameRef.current?.resetAttempt();
  };

  const handleRestartMode = () => {
    setIsPaused(false);
    activeGameRef.current?.resume();
    activeGameRef.current?.restartMode();
  };

  const activeMeta = GameRegistry.get(activeGameId);

  return (
    <>
      {screen === 'home' ? (
        <HomeScreen
          profile={profile}
          onLaunchGame={launchGame}
          onOpenMultiplayer={(gid) => setMpLobbyGameId(gid)}
          onOpenTutorial={(gid) => setTutorialGameId(gid)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenProfile={(tab) => setProfileTab(tab)}
        />
      ) : (
        <div className="game-viewport">
          <canvas ref={canvasRef} className="babylon-canvas" tabIndex={0} />

          {isLoading3D && (
            <div className="modal-backdrop">
              <div className="modal-card" style={{ textAlign: 'center', maxWidth: 380 }}>
                <h2 style={{ color: 'var(--marigold)', marginBottom: 8 }}>
                  Loading {activeMeta.title}...
                </h2>
                <p style={{ fontSize: 14, color: 'var(--muted)' }}>
                  Initializing Babylon.js PBR World &amp; Physics Simulation
                </p>
              </div>
            </div>
          )}

          {loadError && (
            <div className="modal-backdrop">
              <div className="modal-card" style={{ textAlign: 'center' }}>
                <h2 style={{ color: '#ff6b6b', marginBottom: 8 }}>3D World Initialization Error</h2>
                <p style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 16 }}>
                  {loadError}
                </p>
                <button className="btn-primary-game" onClick={exitToHome}>
                  Back to KhelLok Home
                </button>
              </div>
            </div>
          )}

          {hud && !isLoading3D && (
            <GameHUD
              hud={hud}
              showControlsHint={settings.showControlsHint && !showMobileControls}
              isMobileLayout={showMobileControls}
              onPause={handlePause}
              onReset={handleResetAttempt}
              onOpenTutorial={() => {
                handlePause();
                setTutorialGameId(activeGameId);
              }}
            />
          )}

          {showMobileControls && !isLoading3D && !isPaused && !hud?.isMatchComplete && (
            <MobileControls
              gameId={activeGameId}
              hud={hud}
              inputManager={activeGameRef.current?.getInputManager() ?? null}
            />
          )}

          {isPaused && !showSettings && !tutorialGameId && (
            <PauseMenu
              gameId={activeGameId}
              onResume={handleResume}
              onRestart={handleRestartMode}
              onOpenSettings={() => setShowSettings(true)}
              onOpenTutorial={() => setTutorialGameId(activeGameId)}
              onExitToHome={exitToHome}
            />
          )}

          {hud?.isMatchComplete && (
            <ChallengeSummaryModal
              hud={hud}
              onPlayAgain={handleRestartMode}
              onBackHome={exitToHome}
            />
          )}

          {hud?.multiplayer?.opponentDisconnected && (
            <div className="modal-backdrop">
              <div className="modal-card" style={{ textAlign: 'center', maxWidth: 400 }}>
                <h2 style={{ color: 'var(--marigold)', marginBottom: 10 }}>
                  Opponent Disconnected
                </h2>
                <p style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 18 }}>
                  Waiting for reconnection in room <strong>{hud.multiplayer.roomCode}</strong>, or return to KhelLok Home.
                </p>
                <button className="btn-primary-game" onClick={exitToHome}>
                  Return to Home
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mpLobbyGameId && (
        <MultiplayerLobby
          client={mpClient}
          initialGameId={mpLobbyGameId}
          defaultPlayerName={profile.customization.playerName}
          onEnterMatch={(gid) => launchGame(gid, 'multiplayer')}
          onClose={() => setMpLobbyGameId(null)}
        />
      )}

      {tutorialGameId && (
        <TutorialModal
          gameId={tutorialGameId}
          settings={settings}
          onChangeRuleSet={(rs) =>
            handleSettingsChange({ ...settings, regionalRuleSet: rs })
          }
          onClose={() => setTutorialGameId(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
        />
      )}

      {profileTab && (
        <ProfileModal
          profile={profile}
          initialTab={profileTab}
          onUpdateCustomization={handleCustomizationChange}
          onClose={() => setProfileTab(null)}
        />
      )}
    </>
  );
};

export default App;
