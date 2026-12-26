export interface ServerGilliBodyState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  wx: number;
  wy: number;
  wz: number;
  phase: 'positioning' | 'airborne_lift' | 'in_flight' | 'scored';
  flightElapsed: number;
  settleTimer: number;
}

export interface ServerStrikeEvaluation {
  hit: boolean;
  rating: 'perfect' | 'good' | 'glancing' | 'miss';
  accuracyPercent: number;
}

const GRAVITY = -9.81;
const GILLI_MASS = 0.14;
const LINEAR_DAMPING = 0.12;
const ANGULAR_DAMPING = 0.32;
const GROUND_Y = 0.04;
const RESTITUTION = 0.36;
const GROUND_FRICTION = 0.62;
const LIFT_IMPULSE = 1.02;
const SWING_IMPULSE = 3.15;

/**
 * Authoritative server-side 3D rigid-body physics simulation for the Gilli.
 * Ensures both multiplayer clients see identical trajectories and prevents client-side score tampering.
 */
export class ServerGilliPhysics {
  public state: ServerGilliBodyState;

  constructor() {
    this.state = this.createInitialState();
  }

  private createInitialState(): ServerGilliBodyState {
    // Lying flat along X axis (90 deg rotation around Z)
    return {
      x: 0,
      y: 0.06,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      qx: 0,
      qy: 0,
      qz: Math.SQRT1_2,
      qw: Math.SQRT1_2,
      wx: 0,
      wy: 0,
      wz: 0,
      phase: 'positioning',
      flightElapsed: 0,
      settleTimer: 0,
    };
  }

  public reset(): void {
    this.state = this.createInitialState();
  }

  public applyTipLift(forwardX: number, forwardZ: number): void {
    const len = Math.hypot(forwardX, forwardZ) || 1;
    const fx = forwardX / len;
    const fz = forwardZ / len;

    this.state.vx = (fx * LIFT_IMPULSE * 0.14) / GILLI_MASS;
    this.state.vy = LIFT_IMPULSE / GILLI_MASS;
    this.state.vz = (fz * LIFT_IMPULSE * 0.14) / GILLI_MASS;

    // Spin end-over-end
    this.state.wx = fz * 14.5;
    this.state.wy = 3.5;
    this.state.wz = -fx * 14.5;

    this.state.phase = 'airborne_lift';
    this.state.flightElapsed = 0;
    this.state.settleTimer = 0;
  }

  public evaluateAndApplyMidairStrike(params: {
    aimX: number;
    aimZ: number;
    power: number;
    playerX: number;
    playerZ: number;
  }): ServerStrikeEvaluation {
    if (this.state.phase !== 'airborne_lift' || this.state.y < 0.15) {
      return { hit: false, rating: 'miss', accuracyPercent: 0 };
    }

    const clampedPower = Math.max(0.35, Math.min(1.0, params.power));
    const len = Math.hypot(params.aimX, params.aimZ) || 1;
    const fx = params.aimX / len;
    const fz = params.aimZ / len;

    // Evaluate horizontal distance from player strike zone to gilli
    const strikeX = params.playerX + fx * 0.85;
    const strikeZ = params.playerZ + fz * 0.85;
    const dist = Math.hypot(this.state.x - strikeX, this.state.z - strikeZ);

    if (dist > 1.35) {
      return { hit: false, rating: 'miss', accuracyPercent: 0 };
    }

    let rating: 'perfect' | 'good' | 'glancing' = 'glancing';
    let quality = 0.7;
    let accuracyPercent = 45;

    // Sweet spot also rewards striking near peak height (0.75m - 1.8m)
    const heightBonus = this.state.y >= 0.65 && this.state.y <= 2.1;
    if (dist <= 0.45 && heightBonus) {
      rating = 'perfect';
      quality = 1.16;
      accuracyPercent = 94;
    } else if (dist <= 0.85) {
      rating = 'good';
      quality = 0.94;
      accuracyPercent = 76;
    }

    const heightNorm = Math.max(0, Math.min(1, (this.state.y - 0.35) / 1.4));
    const loftY = 0.56 + (1 - heightNorm) * 0.28;
    const dirLen = Math.hypot(fx, loftY, fz) || 1;

    const speed = (SWING_IMPULSE * clampedPower * quality) / GILLI_MASS;
    this.state.vx = (fx / dirLen) * speed;
    this.state.vy = (loftY / dirLen) * speed;
    this.state.vz = (fz / dirLen) * speed;

    this.state.wx = -fz * 18 * clampedPower;
    this.state.wy = 4;
    this.state.wz = fx * 18 * clampedPower;

    this.state.phase = 'in_flight';
    this.state.flightElapsed = 0;
    this.state.settleTimer = 0;

    return { hit: true, rating, accuracyPercent };
  }

  /**
   * Fixed-timestep physics integration (60 Hz).
   * Returns `{ settled, missedLift }` when a phase finishes.
   */
  public step(dt: number): { settled: boolean; missedLift: boolean } {
    if (this.state.phase !== 'airborne_lift' && this.state.phase !== 'in_flight') {
      return { settled: false, missedLift: false };
    }

    this.state.flightElapsed += dt;

    // Gravity + air damping
    this.state.vy += GRAVITY * dt;
    const linDamp = Math.max(0, 1 - LINEAR_DAMPING * dt);
    this.state.vx *= linDamp;
    this.state.vy *= linDamp;
    this.state.vz *= linDamp;

    this.state.x += this.state.vx * dt;
    this.state.y += this.state.vy * dt;
    this.state.z += this.state.vz * dt;

    // Integrate quaternion from angular velocity
    const angDamp = Math.max(0, 1 - ANGULAR_DAMPING * dt);
    this.state.wx *= angDamp;
    this.state.wy *= angDamp;
    this.state.wz *= angDamp;
    this.integrateQuaternion(dt);

    // Ground collision & bounce
    if (this.state.y <= GROUND_Y) {
      this.state.y = GROUND_Y;
      if (this.state.vy < -0.6) {
        this.state.vy = -this.state.vy * RESTITUTION;
      } else {
        this.state.vy = 0;
      }
      const frictionFactor = Math.max(0, 1 - GROUND_FRICTION * 4.2 * dt);
      this.state.vx *= frictionFactor;
      this.state.vz *= frictionFactor;
      this.state.wx *= frictionFactor;
      this.state.wy *= frictionFactor;
      this.state.wz *= frictionFactor;
    }

    // Clamp to maidan fences
    if (this.state.x < -45) {
      this.state.x = -45;
      this.state.vx = Math.abs(this.state.vx) * 0.4;
    } else if (this.state.x > 45) {
      this.state.x = 45;
      this.state.vx = -Math.abs(this.state.vx) * 0.4;
    }
    if (this.state.z < -15) {
      this.state.z = -15;
      this.state.vz = Math.abs(this.state.vz) * 0.4;
    } else if (this.state.z > 91) {
      this.state.z = 91;
      this.state.vz = -Math.abs(this.state.vz) * 0.4;
    }

    // Missed midair strike if gilli returns to ground during lift phase
    if (
      this.state.phase === 'airborne_lift' &&
      this.state.flightElapsed > 0.25 &&
      this.state.y <= GROUND_Y + 0.03 &&
      this.state.vy <= 0.35
    ) {
      this.state.phase = 'scored';
      return { settled: true, missedLift: true };
    }

    // Check settling during in_flight
    const linSpeed = Math.hypot(this.state.vx, this.state.vy, this.state.vz);
    if (this.state.y <= GROUND_Y + 0.08 && linSpeed < 0.28) {
      this.state.settleTimer += dt;
    } else {
      this.state.settleTimer = 0;
    }

    if (this.state.settleTimer >= 0.5 || this.state.flightElapsed > 9.0) {
      this.state.vx = 0;
      this.state.vy = 0;
      this.state.vz = 0;
      this.state.phase = 'scored';
      return { settled: true, missedLift: false };
    }

    return { settled: false, missedLift: false };
  }

  public getHorizontalDistance(): number {
    return Math.round(Math.hypot(this.state.x, this.state.z) * 100) / 100;
  }

  private integrateQuaternion(dt: number): void {
    const { qx, qy, qz, qw, wx, wy, wz } = this.state;
    const halfDt = 0.5 * dt;
    const dqx = halfDt * (wx * qw + wy * qz - wz * qy);
    const dqy = halfDt * (wy * qw + wz * qx - wx * qz);
    const dqz = halfDt * (wz * qw + wx * qy - wy * qx);
    const dqw = halfDt * (-wx * qx - wy * qy - wz * qz);

    let nx = qx + dqx;
    let ny = qy + dqy;
    let nz = qz + dqz;
    let nw = qw + dqw;

    const norm = Math.hypot(nx, ny, nz, nw) || 1;
    this.state.qx = nx / norm;
    this.state.qy = ny / norm;
    this.state.qz = nz / norm;
    this.state.qw = nw / norm;
  }
}
