import colyseus, { type Client } from 'colyseus';
const { Room } = colyseus;
import { GilliDandaState, PlayerSchema } from './schema/GilliDandaState.js';
import { ServerGilliPhysics } from '../physics/ServerGilliPhysics.js';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function calculateServerPoints(
  distanceMeters: number,
  rating: string,
  inCorridor: boolean
): number {
  if (rating === 'miss' || distanceMeters < 0.5) return 0;
  const base = Math.round(distanceMeters * 10);
  const accBonus = rating === 'perfect' ? 50 : rating === 'good' ? 25 : 10;
  const corrBonus = inCorridor && distanceMeters >= 5 ? 20 : 0;
  return base + accBonus + corrBonus;
}

export class GilliDandaRoom extends Room<GilliDandaState> {
  public maxClients = 2;
  private physics = new ServerGilliPhysics();
  private playerOrder: string[] = [];
  private activeStrikeRating: 'perfect' | 'good' | 'glancing' | 'miss' = 'miss';
  private turnAdvanceTimer: ReturnType<typeof setTimeout> | null = null;

  public onCreate(): void {
    const state = new GilliDandaState();
    state.roomCode = generateRoomCode();
    state.totalRounds = 5;
    this.setState(state);
    this.setMetadata({ roomCode: state.roomCode });

    // Fixed 60 Hz authoritative physics loop
    this.setSimulationInterval((deltaMs) => {
      const dt = Math.min(deltaMs / 1000, 0.05);
      this.stepPhysics(dt);
    }, 1000 / 60);

    this.onMessage('player_move', (client, data: { x: number; y: number; z: number; yaw: number; animState: string }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      player.x = Math.max(-45, Math.min(45, Number(data.x) || 0));
      player.y = 0;
      player.z = Math.max(-15, Math.min(91, Number(data.z) || 0));
      player.yaw = Number(data.yaw) || 0;
      player.animState = String(data.animState || 'idle');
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

    this.onMessage('gilli_lift', (client, data: { forwardX: number; forwardZ: number }) => {
      if (
        this.state.matchStatus !== 'playing' ||
        this.state.activeTurnSessionId !== client.sessionId ||
        this.physics.state.phase !== 'positioning'
      ) {
        return;
      }
      this.activeStrikeRating = 'miss';
      this.physics.applyTipLift(Number(data.forwardX) || 0, Number(data.forwardZ) || 1);
      this.syncGilliToState();
    });

    this.onMessage(
      'gilli_strike',
      (
        client,
        data: { aimX: number; aimZ: number; power: number; playerX: number; playerZ: number }
      ) => {
        if (
          this.state.matchStatus !== 'playing' ||
          this.state.activeTurnSessionId !== client.sessionId ||
          this.physics.state.phase !== 'airborne_lift'
        ) {
          return;
        }
        const evalRes = this.physics.evaluateAndApplyMidairStrike({
          aimX: Number(data.aimX) || 0,
          aimZ: Number(data.aimZ) || 1,
          power: Number(data.power) || 0.7,
          playerX: Number(data.playerX) || 0,
          playerZ: Number(data.playerZ) || 0,
        });
        if (evalRes.hit) {
          this.activeStrikeRating = evalRes.rating;
          this.syncGilliToState();
        }
      }
    );

    this.onMessage('reset_turn', (client) => {
      if (
        this.state.matchStatus === 'playing' &&
        this.state.activeTurnSessionId === client.sessionId &&
        this.physics.state.phase === 'positioning'
      ) {
        this.physics.reset();
        this.syncGilliToState();
      }
    });
  }

  public onJoin(client: Client, options: { playerName?: string }): void {
    const player = new PlayerSchema();
    player.sessionId = client.sessionId;
    player.name = (options.playerName || `Player ${this.playerOrder.length + 1}`).slice(0, 16);

    const idx = this.playerOrder.length;
    player.x = idx === 0 ? -0.95 : 2.2;
    player.z = idx === 0 ? -0.85 : -1.4;
    player.yaw = 0;

    this.state.players.set(client.sessionId, player);
    this.playerOrder.push(client.sessionId);
    this.state.opponentDisconnected = false;

    // Auto-start when 2 players have joined
    if (this.playerOrder.length === 2 && this.state.matchStatus === 'waiting') {
      this.startMatch();
    }
  }

  public onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    this.playerOrder = this.playerOrder.filter((id) => id !== client.sessionId);
    if (this.turnAdvanceTimer) {
      clearTimeout(this.turnAdvanceTimer);
      this.turnAdvanceTimer = null;
    }

    if (this.state.matchStatus === 'playing') {
      this.state.opponentDisconnected = true;
      this.state.matchStatus = 'waiting';
      this.physics.reset();
      this.syncGilliToState();
    }
  }

  private startMatch(): void {
    if (this.turnAdvanceTimer) {
      clearTimeout(this.turnAdvanceTimer);
      this.turnAdvanceTimer = null;
    }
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
    this.state.lastShotDistance = 0;
    this.state.lastShotPoints = 0;
    this.state.lastShotRating = '';
    this.physics.reset();
    this.syncGilliToState();
  }

  private stepPhysics(dt: number): void {
    if (this.state.matchStatus !== 'playing') return;

    const { settled, missedLift } = this.physics.step(dt);
    this.syncGilliToState();

    if (settled) {
      const shooter = this.state.players.get(this.state.activeTurnSessionId);
      const dist = missedLift ? 0 : this.physics.getHorizontalDistance();
      const rating = missedLift ? 'miss' : this.activeStrikeRating;
      const inCorridor = Math.abs(this.physics.state.x) <= 14 && this.physics.state.z >= 0;
      const pts = calculateServerPoints(dist, rating, inCorridor);

      this.state.lastShotDistance = dist;
      this.state.lastShotPoints = pts;
      this.state.lastShotRating = rating;

      if (shooter) {
        shooter.score += pts;
        shooter.attemptsTaken += 1;
        if (dist > shooter.bestDistance) {
          shooter.bestDistance = dist;
        }
      }

      // Advance turn after brief celebration pause
      this.turnAdvanceTimer = setTimeout(() => {
        this.advanceTurn();
      }, 2400);
    }
  }

  private advanceTurn(): void {
    if (this.state.matchStatus !== 'playing' || this.playerOrder.length < 2) return;

    const allDone = this.playerOrder.every((id) => {
      const p = this.state.players.get(id);
      return p && p.attemptsTaken >= this.state.totalRounds;
    });

    if (allDone) {
      const p0 = this.state.players.get(this.playerOrder[0]);
      const p1 = this.state.players.get(this.playerOrder[1]);
      if (p0 && p1) {
        if (p0.score > p1.score) this.state.winnerName = p0.name;
        else if (p1.score > p0.score) this.state.winnerName = p1.name;
        else this.state.winnerName = 'Draw!';
      }
      this.state.matchStatus = 'finished';
      this.physics.reset();
      this.syncGilliToState();
      return;
    }

    const currIdx = this.playerOrder.indexOf(this.state.activeTurnSessionId);
    const nextIdx = (currIdx + 1) % this.playerOrder.length;
    this.state.activeTurnSessionId = this.playerOrder[nextIdx];

    const nextPlayer = this.state.players.get(this.state.activeTurnSessionId);
    this.state.currentRound = Math.min(
      this.state.totalRounds,
      (nextPlayer?.attemptsTaken ?? 0) + 1
    );

    this.physics.reset();
    this.syncGilliToState();
  }

  private syncGilliToState(): void {
    const s = this.physics.state;
    this.state.gilliPhase = s.phase;
    this.state.gilliX = s.x;
    this.state.gilliY = s.y;
    this.state.gilliZ = s.z;
    this.state.gilliQx = s.qx;
    this.state.gilliQy = s.qy;
    this.state.gilliQz = s.qz;
    this.state.gilliQw = s.qw;
  }
}
