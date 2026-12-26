export type GraphicsQuality = 'low' | 'medium' | 'high';

export type GameId = 'gilli-danda' | 'kancha' | 'lagori' | 'kite-flying';

export type GameMode = 'practice' | 'challenge' | 'ai' | 'multiplayer';

export type HeadgearStyle = 'headband' | 'turban' | 'cap' | 'none';

export interface CharacterCustomization {
  playerName: string;
  kurtaColor: string;
  accentColor: string;
  trouserColor: string;
  skinTone: string;
  headgear: HeadgearStyle;
}

export const DEFAULT_CHARACTER_CUSTOMIZATION: CharacterCustomization = {
  playerName: 'Aarav',
  kurtaColor: '#F2701E',
  accentColor: '#FACC15',
  trouserColor: '#F0E8D6',
  skinTone: '#C28A5E',
  headgear: 'headband',
};

export interface GameSettings {
  shadowQuality: GraphicsQuality;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  ambienceEnabled: boolean;
  cameraSensitivity: number; // 0.3..2.0
  showControlsHint: boolean;
  mobileControlsMode: 'auto' | 'always' | 'off';
  regionalRuleSet: string;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  shadowQuality: 'medium',
  soundEnabled: true,
  soundVolume: 0.7,
  ambienceEnabled: true,
  cameraSensitivity: 1.0,
  showControlsHint: true,
  mobileControlsMode: 'auto',
  regionalRuleSet: 'standard',
};

export interface RegionalRuleOption {
  id: string;
  label: string;
  description: string;
}

export interface GameCulturalInfo {
  origins: string;
  traditionalEquipment: string;
  howPlayed: string;
  regionalVariations: string;
}

export interface GameModeOption {
  id: GameMode;
  label: string;
  description: string;
}

export interface GameMetadata {
  id: GameId;
  title: string;
  hindiTitle: string;
  tagline: string;
  description: string;
  status: 'playable';
  difficulty: 'Easy' | 'Medium' | 'Skill-Based';
  accentColor: string;
  gradient: string;
  badge: string;
  playersLabel: string;
  category: string;
  modes: GameModeOption[];
  ruleSets: RegionalRuleOption[];
  culturalInfo: GameCulturalInfo;
  controlsSummary: Array<{ key: string; action: string }>;
}

export interface MatchSummaryItem {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface MultiplayerHUDState {
  roomCode: string;
  myPlayerId: string;
  myName: string;
  opponentName: string;
  isMyTurn: boolean;
  myScore: number;
  opponentScore: number;
  myBestMetric: number;
  opponentBestMetric: number;
  metricUnit: string;
  currentRound: number;
  totalRounds: number;
  matchStatus: 'waiting' | 'playing' | 'finished';
  winnerName: string;
  opponentDisconnected: boolean;
}

export interface UnifiedHUDState {
  gameId: GameId;
  mode: GameMode;
  phaseLabel: string;
  score: number;
  attemptLabel: string;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  timerSeconds: number | null;
  powerRatio: number; // 0..1
  powerLabel: string;
  isCharging: boolean;
  liveBanner: string | null;
  bannerSubtext: string | null;
  contextualHint: string;
  fps: number;
  isMatchComplete: boolean;
  matchSummaryTitle: string;
  matchSummaryRows: MatchSummaryItem[];
  xpEarned: number;
  multiplayer: MultiplayerHUDState | null;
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
