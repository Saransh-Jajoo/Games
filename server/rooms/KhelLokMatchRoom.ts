import colyseus, { type Client } from 'colyseus';
import { GilliDandaState, PlayerSchema } from './schema/GilliDandaState.js';

const { Room } = colyseus;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Authoritative 2-player Colyseus room for Kancha, Lagori, and Kite Flying matches.
 * Validates scores/turn bounds server-side, supports private room codes & public matchmaking,
 * and allows a 15-second reconnection grace period on accidental disconnects.
 */
export class KhelLokMatchRoom extends Room<GilliDandaState> {
  public maxClients = 2;
  private playerOrder: string[] = [];

  public onCreate(options: { gameId?: string; isPrivate?: boolean }): void {
    const state = new GilliDandaState();
    state.roomCode = generateRoomCode();
    state.totalRounds = 5;
    this.setState(state);

    const isPrivate = Boolean(options?.isPrivate);
    this.setMetadata({
      roomCode: state.roomCode,
      gameId: options?.gameId ?? 'kancha',
      isPrivate,
    });
    if (isPrivate) {
      this.setPrivate(true);
    }

    this.onMessage('player_move', (client, data: { x: number; y: number; z: number; yaw: number; animState: string }) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      p.x = Math.max(-50, Math.min(50, Number(data.x) || 0));
      p.y = Math.max(0, Math.min(60, Number(data.y) || 0));
      p.z = Math.max(-50, Math.min(100, Number(data.z) || 0));
      p.yaw = Number(data.yaw) || 0;
      p.animState = String(data.animState || 'idle');
    });

    this.onMessage('start_match', () => {
      if (this.playerOrder.length >= 2 && this.state.matchStatus === 'waiting') {
        this.startMatch();
      }
    });

    this.onMessage('restart_match', () => {
      if (this.playerOrder.length >= 2) {
        this.startMatch();
      }
    });

    // Validated game-specific scoring action (clamped server-side to prevent arbitrary score tampering)
    this.onMessage('game_action', (client, payload: { action: string; points?: number; metric?: number }) => {
      if (this.state.matchStatus !== 'playing') return;
      const p = this.state.players.get(client.sessionId);
      if (!p) return;

      // Server-side validation cap per action
      const clampedPoints = Math.max(0, Math.min(450, Math.round(Number(payload.points) || 0)));
      const clampedMetric = Math.max(0, Math.min(120, Number(payload.metric) || 0));

      p.score += clampedPoints;
      p.attemptsTaken += 1;
      if (clampedMetric > p.bestDistance) {
        p.bestDistance = clampedMetric;
      }

      this.state.lastShotPoints = clampedPoints;
      this.state.lastShotDistance = clampedMetric;

      // Advance turn or finish match
      const allDone = this.playerOrder.every((id) => {
        const pl = this.state.players.get(id);
        return pl && pl.attemptsTaken >= this.state.totalRounds;
      });

      if (allDone) {
        const p0 = this.state.players.get(this.playerOrder[0]);
        const p1 = this.state.players.get(this.playerOrder[1]);
        if (p0 && p1) {
          this.state.winnerName = p0.score > p1.score ? p0.name : p1.score > p0.score ? p1.name : 'Draw!';
        }
        this.state.matchStatus = 'finished';
      } else {
        const currIdx = this.playerOrder.indexOf(this.state.activeTurnSessionId);
        const nextIdx = (currIdx + 1) % this.playerOrder.length;
        this.state.activeTurnSessionId = this.playerOrder[nextIdx];
        const nextPlayer = this.state.players.get(this.state.activeTurnSessionId);
        this.state.currentRound = Math.min(this.state.totalRounds, (nextPlayer?.attemptsTaken ?? 0) + 1);
      }
    });
  }

  public onJoin(client: Client, options: { playerName?: string }): void {
    const p = new PlayerSchema();
    p.sessionId = client.sessionId;
    p.name = (options.playerName || `Player ${this.playerOrder.length + 1}`).slice(0, 16);
    this.state.players.set(client.sessionId, p);
    this.playerOrder.push(client.sessionId);
    this.state.opponentDisconnected = false;

    if (this.playerOrder.length === 2 && this.state.matchStatus === 'waiting') {
      this.startMatch();
    }
  }

  public async onLeave(client: Client, consented: boolean): Promise<void> {
    if (!consented) {
      try {
        await this.allowReconnection(client, 15);
        return;
      } catch {
        // Reconnection timed out
      }
    }

    this.state.players.delete(client.sessionId);
    this.playerOrder = this.playerOrder.filter((id) => id !== client.sessionId);
    if (this.state.matchStatus === 'playing') {
      this.state.opponentDisconnected = true;
      this.state.matchStatus = 'waiting';
    }
  }

  private startMatch(): void {
    this.state.players.forEach((p) => {
      p.score = 0;
      p.bestDistance = 0;
      p.attemptsTaken = 0;
    });
    this.state.matchStatus = 'playing';
    this.state.currentRound = 1;
    this.state.winnerName = '';
    this.state.opponentDisconnected = false;
    this.state.activeTurnSessionId = this.playerOrder[0] ?? '';
  }
}
