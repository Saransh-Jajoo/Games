import {
  CharacterCustomization,
  DEFAULT_CHARACTER_CUSTOMIZATION,
  GameId,
  GameMode,
} from './types';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  gameId: GameId | 'platform';
  xpReward: number;
  icon: string;
}

export interface MatchHistoryEntry {
  id: string;
  gameId: GameId;
  mode: GameMode;
  score: number;
  bestMetric: string;
  timestamp: number;
}

export interface LeaderboardEntry {
  playerName: string;
  gameId: GameId;
  score: number;
  metricLabel: string;
  date: string;
}

export interface PlayerProfile {
  customization: CharacterCustomization;
  xp: number;
  level: number;
  gamesPlayed: number;
  unlockedAchievements: string[];
  recentlyPlayed: GameId[];
  history: MatchHistoryEntry[];
  leaderboards: Record<GameId, LeaderboardEntry[]>;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_match',
    title: 'Welcome to KhelLok',
    description: 'Complete your first match in any traditional Indian game.',
    gameId: 'platform',
    xpReward: 50,
    icon: '🏆',
  },
  {
    id: 'all_four_explorer',
    title: 'Heritage Explorer',
    description: 'Play all four KhelLok games: Gilli Danda, Kancha, Lagori, and Patang.',
    gameId: 'platform',
    xpReward: 200,
    icon: '🌟',
  },
  {
    id: 'gilli_40m',
    title: 'Maidan Slugger',
    description: 'Launch a Gilli beyond 40 meters in a single strike.',
    gameId: 'gilli-danda',
    xpReward: 100,
    icon: '🪵',
  },
  {
    id: 'kancha_sharpshooter',
    title: 'Courtyard Sharpshooter',
    description: 'Score 300+ points in a Kancha match.',
    gameId: 'kancha',
    xpReward: 100,
    icon: '🔮',
  },
  {
    id: 'lagori_rebuilder',
    title: 'Lagori Champion!',
    description: 'Successfully shatter and rebuild all 7 stones in Lagori.',
    gameId: 'lagori',
    xpReward: 120,
    icon: '🪨',
  },
  {
    id: 'patang_soarer',
    title: 'Kai Po Che!',
    description: 'Score 400+ points flying through sky rings in Patang.',
    gameId: 'kite-flying',
    xpReward: 100,
    icon: '🪁',
  },
  {
    id: 'multiplayer_pioneer',
    title: 'Village Rival',
    description: 'Complete a 2-player online match on KhelLok.',
    gameId: 'platform',
    xpReward: 125,
    icon: '🤝',
  },
];

const PROFILE_KEY = 'khellok_profile_v1';

export function computeLevelFromXP(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1;
}

export function createDefaultProfile(): PlayerProfile {
  return {
    customization: { ...DEFAULT_CHARACTER_CUSTOMIZATION },
    xp: 0,
    level: 1,
    gamesPlayed: 0,
    unlockedAchievements: [],
    recentlyPlayed: [],
    history: [],
    leaderboards: {
      'gilli-danda': [],
      kancha: [],
      lagori: [],
      'kite-flying': [],
    },
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const def = createDefaultProfile();
    return {
      ...def,
      ...parsed,
      customization: {
        ...def.customization,
        ...(parsed.customization ?? {}),
      },
      leaderboards: {
        ...def.leaderboards,
        ...(parsed.leaderboards ?? {}),
      },
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function recordGamePlayed(
  profile: PlayerProfile,
  params: {
    gameId: GameId;
    mode: GameMode;
    score: number;
    bestMetricLabel: string;
    extraAchievementIds?: string[];
  }
): { nextProfile: PlayerProfile; newlyUnlocked: AchievementDef[]; xpGained: number } {
  const next: PlayerProfile = {
    ...profile,
    unlockedAchievements: [...profile.unlockedAchievements],
    recentlyPlayed: [
      params.gameId,
      ...profile.recentlyPlayed.filter((g) => g !== params.gameId),
    ].slice(0, 4),
    history: [
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        gameId: params.gameId,
        mode: params.mode,
        score: params.score,
        bestMetric: params.bestMetricLabel,
        timestamp: Date.now(),
      },
      ...profile.history,
    ].slice(0, 20),
    leaderboards: {
      ...profile.leaderboards,
      [params.gameId]: [
        ...(profile.leaderboards[params.gameId] ?? []),
        {
          playerName: profile.customization.playerName || 'Player',
          gameId: params.gameId,
          score: params.score,
          metricLabel: params.bestMetricLabel,
          date: new Date().toLocaleDateString(),
        },
      ]
        .sort((a, b) => b.score - a.score)
        .slice(0, 8),
    },
    gamesPlayed: profile.gamesPlayed + 1,
  };

  let xpGained = Math.max(25, Math.min(250, Math.round(params.score * 0.15) + 25));
  const candidates = new Set<string>(params.extraAchievementIds ?? []);
  candidates.add('first_match');
  if (params.mode === 'multiplayer') candidates.add('multiplayer_pioneer');

  const playedSet = new Set<GameId>(next.history.map((h) => h.gameId));
  if (
    playedSet.has('gilli-danda') &&
    playedSet.has('kancha') &&
    playedSet.has('lagori') &&
    playedSet.has('kite-flying')
  ) {
    candidates.add('all_four_explorer');
  }

  const newlyUnlocked: AchievementDef[] = [];
  for (const id of candidates) {
    if (!next.unlockedAchievements.includes(id)) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        next.unlockedAchievements.push(id);
        newlyUnlocked.push(def);
        xpGained += def.xpReward;
      }
    }
  }

  next.xp = profile.xp + xpGained;
  next.level = computeLevelFromXP(next.xp);
  saveProfile(next);

  return { nextProfile: next, newlyUnlocked, xpGained };
}
