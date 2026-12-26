export type GraphicsQuality = 'low' | 'medium' | 'high';

export type GameMode = 'practice' | 'challenge' | 'multiplayer';

export interface GameSettings {
  shadowQuality: GraphicsQuality;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  cameraSensitivity: number; // 0.3..2.0
  showControlsHint: boolean;
  mobileControlsMode: 'auto' | 'always' | 'off';
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  shadowQuality: 'medium',
  soundEnabled: true,
  soundVolume: 0.7,
  cameraSensitivity: 1.0,
  showControlsHint: true,
  mobileControlsMode: 'auto',
};

export interface GameMetadata {
  id: string;
  title: string;
  hindiTitle: string;
  tagline: string;
  description: string;
  status: 'playable' | 'coming_soon';
  accentColor: string;
  gradient: string;
  badge: string;
  playersLabel: string;
  category: string;
}

export interface IGameInstance {
  init(): Promise<void>;
  start(): void;
  pause(): void;
  resume(): void;
  resetAttempt(): void;
  restartMode(): void;
  applySettings(settings: GameSettings): void;
  dispose(): void;
}
