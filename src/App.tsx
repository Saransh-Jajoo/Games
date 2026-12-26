import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_GAME_SETTINGS,
  GameMode,
  GameSettings,
} from './platform/types';
import { gameLauncher } from './platform/GameLauncher';
import { GilliDandaGame } from './games/gilli-danda/GilliDandaGame';
import { GilliDandaHUDState } from './games/gilli-danda/gameplay/GameLoopController';
import { MultiplayerClient } from './multiplayer/MultiplayerClient';
import { HomeScreen } from './components/HomeScreen';
import { GameHUD } from './components/GameHUD';
import { PauseMenu } from './components/PauseMenu';
import { TutorialModal } from './components/TutorialModal';
import { SettingsModal } from './components/SettingsModal';
import { ChallengeSummaryModal } from './components/ChallengeSummaryModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { MobileControls } from './components/MobileControls';

type ScreenView = 'home' | 'playing';

const SETTINGS_STORAGE_KEY = 'desiplay_settings_v1';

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
  const [gameMode, setGameMode] = useState<GameMode>('practice');
  const [settings, setSettings] = useState<GameSettings>(loadSavedSettings);
  const [hud, setHud] = useState<GilliDandaHUDState | null>(null);
  const [isLoading3D, setIsLoading3D] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMultiplayerLobby, setShowMultiplayerLobby] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeGameRef = useRef<GilliDandaGame | null>(null);
  const mpClient = useMemo(() => new MultiplayerClient(), []);

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    const touch =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 780;
    setIsTouchDevice(touch);
  }, []);

  const showMobileControls =
    settings.mobileControlsMode === 'always' ||
    (settings.mobileControlsMode === 'auto' && isTouchDevice);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    activeGameRef.current?.applySettings(next);
  }, []);

  const launchMode = useCallback((mode: GameMode) => {
    setGameMode(mode);
    setHud(null);
    setLoadError(null);
    setIsPaused(false);
    setShowMultiplayerLobby(false);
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

  // Mount / unmount Babylon.js + Havok 3D engine when entering/leaving playing screen
  useEffect(() => {
    if (screen !== 'playing' || !canvasRef.current) return;

    let cancelled = false;
    setIsLoading3D(true);
    setLoadError(null);

    const instance = new GilliDandaGame({
      canvas: canvasRef.current,
      mode: gameMode,
      settings,
      multiplayerClient: gameMode === 'multiplayer' ? mpClient : null,
      onHUDUpdate: (nextHud) => {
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
    });

    activeGameRef.current = instance;

    gameLauncher
      .launch('gilli-danda', instance)
      .then(() => {
        if (!cancelled) setIsLoading3D(false);
      })
      .catch((err) => {
        console.error('[DesiPlay] Failed to initialize Gilli Danda 3D:', err);
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to initialize 3D physics engine.'
          );
          setIsLoading3D(false);
        }
      });

    return () => {
      cancelled = true;
      gameLauncher.stopCurrent();
      activeGameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, gameMode]);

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

  const showMatchFinished =
    hud !== null &&
    (hud.phase === 'challenge_complete' ||
      hud.multiplayer?.matchStatus === 'finished');

  return (
    <>
      {screen === 'home' ? (
        <HomeScreen
          onPlaySinglePlayer={(mode) => launchMode(mode)}
          onOpenMultiplayer={() => setShowMultiplayerLobby(true)}
          onOpenTutorial={() => setShowTutorial(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      ) : (
        <div className="game-viewport">
          <canvas ref={canvasRef} className="babylon-canvas" tabIndex={0} />

          {isLoading3D && (
            <div className="modal-backdrop">
              <div className="modal-card" style={{ textAlign: 'center', maxWidth: 360 }}>
                <h2 style={{ color: 'var(--marigold)', marginBottom: 8 }}>
                  Loading Village Maidan...
                </h2>
                <p style={{ fontSize: 14, color: 'var(--muted)' }}>
                  Initializing Babylon.js &amp; Havok 3D Physics Engine
                </p>
              </div>
            </div>
          )}

          {loadError && (
            <div className="modal-backdrop">
              <div className="modal-card" style={{ textAlign: 'center' }}>
                <h2 style={{ color: '#ff6b6b', marginBottom: 8 }}>3D Initialization Error</h2>
                <p style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 16 }}>
                  {loadError}
                </p>
                <button className="btn-primary-game" onClick={exitToHome}>
                  Back to Home
                </button>
              </div>
            </div>
          )}

          {hud && !isLoading3D && (
            <GameHUD
              hud={hud}
              showControlsHint={settings.showControlsHint && !showMobileControls}
              onPause={handlePause}
              onReset={handleResetAttempt}
              onOpenTutorial={() => {
                handlePause();
                setShowTutorial(true);
              }}
            />
          )}

          {showMobileControls && !isLoading3D && !isPaused && !showMatchFinished && (
            <MobileControls
              inputManager={activeGameRef.current?.getInputManager() ?? null}
            />
          )}

          {isPaused && !showSettings && !showTutorial && (
            <PauseMenu
              onResume={handleResume}
              onRestart={handleRestartMode}
              onOpenSettings={() => setShowSettings(true)}
              onOpenTutorial={() => setShowTutorial(true)}
              onExitToHome={exitToHome}
            />
          )}

          {showMatchFinished && hud && (
            <ChallengeSummaryModal
              score={hud.score}
              multiplayer={hud.multiplayer}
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
                  Waiting for another player to join room <strong>{hud.multiplayer.roomCode}</strong>, or return to the DesiPlay home screen.
                </p>
                <button className="btn-primary-game" onClick={exitToHome}>
                  Return to Home
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showMultiplayerLobby && (
        <MultiplayerLobby
          client={mpClient}
          onEnterMatch={() => launchMode('multiplayer')}
          onClose={() => setShowMultiplayerLobby(false)}
        />
      )}

      {showTutorial && (
        <TutorialModal
          onClose={() => {
            setShowTutorial(false);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  );
};

export default App;
