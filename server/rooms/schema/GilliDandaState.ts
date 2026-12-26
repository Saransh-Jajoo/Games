import { Schema, MapSchema, defineTypes } from '@colyseus/schema';

export class PlayerSchema extends Schema {
  declare sessionId: string;
  declare name: string;
  declare x: number;
  declare y: number;
  declare z: number;
  declare yaw: number;
  declare animState: string;
  declare score: number;
  declare bestDistance: number;
  declare attemptsTaken: number;
  declare ready: boolean;

  constructor() {
    super();
    this.sessionId = '';
    this.name = 'Player';
    this.x = -0.95;
    this.y = 0;
    this.z = -0.85;
    this.yaw = 0;
    this.animState = 'idle';
    this.score = 0;
    this.bestDistance = 0;
    this.attemptsTaken = 0;
    this.ready = true;
  }
}

defineTypes(PlayerSchema, {
  sessionId: 'string',
  name: 'string',
  x: 'number',
  y: 'number',
  z: 'number',
  yaw: 'number',
  animState: 'string',
  score: 'number',
  bestDistance: 'number',
  attemptsTaken: 'number',
  ready: 'boolean',
});

export class GilliDandaState extends Schema {
  declare roomCode: string;
  declare matchStatus: string;
  declare activeTurnSessionId: string;
  declare currentRound: number;
  declare totalRounds: number;
  declare winnerName: string;
  declare opponentDisconnected: boolean;

  declare gilliPhase: string;
  declare gilliX: number;
  declare gilliY: number;
  declare gilliZ: number;
  declare gilliQx: number;
  declare gilliQy: number;
  declare gilliQz: number;
  declare gilliQw: number;

  declare lastShotDistance: number;
  declare lastShotPoints: number;
  declare lastShotRating: string;

  declare players: MapSchema<PlayerSchema>;

  constructor() {
    super();
    this.roomCode = '';
    this.matchStatus = 'waiting';
    this.activeTurnSessionId = '';
    this.currentRound = 1;
    this.totalRounds = 5;
    this.winnerName = '';
    this.opponentDisconnected = false;

    this.gilliPhase = 'positioning';
    this.gilliX = 0;
    this.gilliY = 0.06;
    this.gilliZ = 0;
    this.gilliQx = 0;
    this.gilliQy = 0;
    this.gilliQz = Math.SQRT1_2;
    this.gilliQw = Math.SQRT1_2;

    this.lastShotDistance = 0;
    this.lastShotPoints = 0;
    this.lastShotRating = '';
    this.players = new MapSchema<PlayerSchema>();
  }
}

defineTypes(GilliDandaState, {
  roomCode: 'string',
  matchStatus: 'string',
  activeTurnSessionId: 'string',
  currentRound: 'number',
  totalRounds: 'number',
  winnerName: 'string',
  opponentDisconnected: 'boolean',
  gilliPhase: 'string',
  gilliX: 'number',
  gilliY: 'number',
  gilliZ: 'number',
  gilliQx: 'number',
  gilliQy: 'number',
  gilliQz: 'number',
  gilliQw: 'number',
  lastShotDistance: 'number',
  lastShotPoints: 'number',
  lastShotRating: 'string',
  players: { map: PlayerSchema },
});
