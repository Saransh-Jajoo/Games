export interface RemotePlayerSnapshot {
  sessionId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  animState: string;
  score: number;
  bestDistance: number;
  attemptsTaken: number;
  ready: boolean;
}

export interface ServerRoomSnapshot {
  roomId: string;
  roomCode: string;
  matchStatus: 'waiting' | 'playing' | 'finished';
  activeTurnSessionId: string;
  currentRound: number;
  totalRounds: number;
  winnerName: string;
  opponentDisconnected: boolean;

  gilliPhase: 'positioning' | 'airborne_lift' | 'in_flight' | 'scored';
  gilliX: number;
  gilliY: number;
  gilliZ: number;
  gilliQx: number;
  gilliQy: number;
  gilliQz: number;
  gilliQw: number;

  lastShotDistance: number;
  lastShotPoints: number;
  lastShotRating: string;

  players: RemotePlayerSnapshot[];
}
