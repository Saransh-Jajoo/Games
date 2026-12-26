import { Client, Room } from 'colyseus.js';
import { GameId } from '../platform/types';
import { RemotePlayerSnapshot, ServerRoomSnapshot } from './types';

function getDefaultServerUrls(): { wsUrl: string; httpUrl: string } {
  if (typeof window === 'undefined') {
    return { wsUrl: 'ws://localhost:2567', httpUrl: 'http://localhost:2567' };
  }
  const host = window.location.hostname || 'localhost';
  const isSecure = window.location.protocol === 'https:';
  return {
    wsUrl: `${isSecure ? 'wss' : 'ws'}://${host}:2567`,
    httpUrl: `${isSecure ? 'https' : 'http'}://${host}:2567`,
  };
}

function gameIdToRoomName(gameId: GameId): string {
  switch (gameId) {
    case 'gilli-danda':
      return 'gilli_danda';
    case 'kancha':
      return 'kancha';
    case 'lagori':
      return 'lagori';
    case 'kite-flying':
      return 'kite_flying';
  }
}

export class MultiplayerClient {
  private client: Client;
  private httpUrl: string;
  private room: Room | null = null;
  private listeners: Array<(snap: ServerRoomSnapshot) => void> = [];
  private latestSnapshot: ServerRoomSnapshot | null = null;

  constructor(customWsUrl?: string, customHttpUrl?: string) {
    const defaults = getDefaultServerUrls();
    this.client = new Client(customWsUrl ?? defaults.wsUrl);
    this.httpUrl = customHttpUrl ?? defaults.httpUrl;
  }

  public get sessionId(): string {
    return this.room?.sessionId ?? '';
  }

  public get isConnected(): boolean {
    return this.room !== null;
  }

  public getLatestSnapshot(): ServerRoomSnapshot | null {
    return this.latestSnapshot;
  }

  public onSnapshot(cb: (snap: ServerRoomSnapshot) => void): () => void {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== cb);
    };
  }

  public async createRoom(
    playerName: string,
    gameId: GameId = 'gilli-danda',
    isPrivate = true
  ): Promise<ServerRoomSnapshot> {
    this.leave();
    this.room = await this.client.create(gameIdToRoomName(gameId), {
      playerName: playerName.trim() || 'Player 1',
      gameId,
      isPrivate,
    });
    return this.attachRoomListeners(this.room);
  }

  public async quickMatch(
    playerName: string,
    gameId: GameId = 'gilli-danda'
  ): Promise<ServerRoomSnapshot> {
    this.leave();
    this.room = await this.client.joinOrCreate(gameIdToRoomName(gameId), {
      playerName: playerName.trim() || 'Player',
      gameId,
      isPrivate: false,
    });
    return this.attachRoomListeners(this.room);
  }

  public async joinRoomByCode(
    roomCode: string,
    playerName: string
  ): Promise<{ snapshot: ServerRoomSnapshot; roomName: string }> {
    this.leave();
    const cleaned = roomCode.trim().toUpperCase();
    if (!cleaned) {
      throw new Error('Please enter a valid room code.');
    }

    const res = await fetch(`${this.httpUrl}/api/room-by-code/${encodeURIComponent(cleaned)}`);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Room "${cleaned}" not found. Check the code and try again.`);
    }

    const data: { roomId: string; roomName: string } = await res.json();
    this.room = await this.client.joinById(data.roomId, {
      playerName: playerName.trim() || 'Player 2',
    });
    const snapshot = await this.attachRoomListeners(this.room);
    return { snapshot, roomName: data.roomName };
  }

  private attachRoomListeners(room: Room): Promise<ServerRoomSnapshot> {
    return new Promise((resolve) => {
      let resolved = false;

      const emitFromState = (state: Record<string, unknown>) => {
        const players: RemotePlayerSnapshot[] = [];
        const rawPlayers = state.players as {
          forEach?: (fn: (val: Record<string, unknown>, key: string) => void) => void;
        } | undefined;
        rawPlayers?.forEach?.((p, key) => {
          players.push({
            sessionId: String(p.sessionId ?? key),
            name: String(p.name ?? 'Player'),
            x: Number(p.x ?? 0),
            y: Number(p.y ?? 0),
            z: Number(p.z ?? 0),
            yaw: Number(p.yaw ?? 0),
            animState: String(p.animState ?? 'idle'),
            score: Number(p.score ?? 0),
            bestDistance: Number(p.bestDistance ?? 0),
            attemptsTaken: Number(p.attemptsTaken ?? 0),
            ready: Boolean(p.ready),
          });
        });

        const snap: ServerRoomSnapshot = {
          roomId: room.id,
          roomCode: String(state.roomCode ?? ''),
          matchStatus: (state.matchStatus as ServerRoomSnapshot['matchStatus']) ?? 'waiting',
          activeTurnSessionId: String(state.activeTurnSessionId ?? ''),
          currentRound: Number(state.currentRound ?? 1),
          totalRounds: Number(state.totalRounds ?? 5),
          winnerName: String(state.winnerName ?? ''),
          opponentDisconnected: Boolean(state.opponentDisconnected),

          gilliPhase: (state.gilliPhase as ServerRoomSnapshot['gilliPhase']) ?? 'positioning',
          gilliX: Number(state.gilliX ?? 0),
          gilliY: Number(state.gilliY ?? 0.06),
          gilliZ: Number(state.gilliZ ?? 0),
          gilliQx: Number(state.gilliQx ?? 0),
          gilliQy: Number(state.gilliQy ?? 0),
          gilliQz: Number(state.gilliQz ?? 0.7071),
          gilliQw: Number(state.gilliQw ?? 0.7071),

          lastShotDistance: Number(state.lastShotDistance ?? 0),
          lastShotPoints: Number(state.lastShotPoints ?? 0),
          lastShotRating: String(state.lastShotRating ?? ''),
          players,
        };

        this.latestSnapshot = snap;
        for (const fn of this.listeners) fn(snap);

        if (!resolved) {
          resolved = true;
          resolve(snap);
        }
      };

      room.onStateChange((state) => {
        emitFromState(state as unknown as Record<string, unknown>);
      });

      room.onLeave(() => {
        this.room = null;
      });
    });
  }

  public sendPlayerMove(x: number, y: number, z: number, yaw: number, animState: string): void {
    this.room?.send('player_move', { x, y, z, yaw, animState });
  }

  public sendLift(forwardX: number, forwardZ: number): void {
    this.room?.send('gilli_lift', { forwardX, forwardZ });
  }

  public sendStrike(aimX: number, aimZ: number, power: number, playerX: number, playerZ: number): void {
    this.room?.send('gilli_strike', { aimX, aimZ, power, playerX, playerZ });
  }

  public sendGameAction(action: string, data: Record<string, unknown>): void {
    this.room?.send('game_action', { action, ...data });
  }

  public sendStartMatch(): void {
    this.room?.send('start_match');
  }

  public sendRestartMatch(): void {
    this.room?.send('restart_match');
  }

  public sendResetTurn(): void {
    this.room?.send('reset_turn');
  }

  public leave(): void {
    if (this.room) {
      try {
        this.room.leave();
      } catch {
        // ignore
      }
      this.room = null;
    }
    this.latestSnapshot = null;
  }
}
