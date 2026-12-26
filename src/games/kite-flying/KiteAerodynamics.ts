export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface KiteAeroState {
  pos: Vec3;
  vel: Vec3;
  pitch: number; // radians
  roll: number; // bank angle radians
  yaw: number;
  stringLength: number; // meters
  tension: number; // 0..1 normalized tension
  wind: Vec3;
  altitude: number;
}

export interface KiteControlInput {
  steerX: number; // -1 (left) .. +1 (right)
  pitchInput: number; // +1 (climb) .. -1 (dive)
  pulling: boolean; // Kheench (reel in & increase lift)
  releasing: boolean; // Dheel (pay out string)
}

const AIR_DENSITY = 1.225;
const KITE_AREA = 0.62; // m^2
const KITE_MASS = 0.16; // kg
const GRAVITY = 9.81;

/**
 * Physically motivated 3D aerodynamic kite simulation.
 * Models wind gusts, relative airflow, lift, drag, gravity, bank steering, and tether string tension.
 */
export class KiteAerodynamics {
  public state: KiteAeroState;
  private time = 0;
  private readonly anchor: Vec3;
  private readonly gustStrength: number;

  constructor(anchor: Vec3, ruleSet = 'standard') {
    this.anchor = { ...anchor };
    this.gustStrength = ruleSet === 'monsoon-gusts' ? 1.55 : 1.0;
    this.state = this.createInitialState();
  }

  private createInitialState(): KiteAeroState {
    return {
      pos: { x: this.anchor.x, y: this.anchor.y + 10, z: this.anchor.z + 14 },
      vel: { x: 0, y: 0.5, z: 0.5 },
      pitch: 0.42,
      roll: 0,
      yaw: 0,
      stringLength: 19,
      tension: 0.35,
      wind: { x: 0, y: 0.4, z: 9.5 },
      altitude: 10,
    };
  }

  public reset(): void {
    this.time = 0;
    this.state = this.createInitialState();
  }

  public step(dt: number, input: KiteControlInput): KiteAeroState {
    this.time += dt;

    // 1. Dynamic shifting rooftop wind with gusts
    const baseWindZ = (9.2 + Math.sin(this.time * 0.45) * 2.2) * this.gustStrength;
    const gustX = (Math.sin(this.time * 0.72) * 2.4 + Math.cos(this.time * 1.3) * 1.1) * this.gustStrength;
    const updraftY = 0.65 + Math.sin(this.time * 0.9) * 0.5;
    this.state.wind = { x: gustX, y: updraftY, z: baseWindZ };

    // 2. Reel control (Kheench pulls in & boosts lift; Dheel lets out line)
    if (input.pulling) {
      this.state.stringLength = Math.max(8, this.state.stringLength - 5.5 * dt);
    } else if (input.releasing) {
      this.state.stringLength = Math.min(54, this.state.stringLength + 7.5 * dt);
    }

    // 3. Smooth kite attitude (roll & pitch)
    const targetRoll = input.steerX * 0.78;
    const targetPitch = 0.38 + input.pitchInput * 0.32 + (input.pulling ? 0.22 : 0);
    this.state.roll += (targetRoll - this.state.roll) * Math.min(1, dt * 6.5);
    this.state.pitch += (targetPitch - this.state.pitch) * Math.min(1, dt * 5.5);

    // 4. Relative airflow (clamped for numerical stability in explicit integration)
    const relX = this.state.wind.x - this.state.vel.x;
    const relY = this.state.wind.y - this.state.vel.y;
    const relZ = this.state.wind.z - this.state.vel.z;
    const rawRelSpeed = Math.hypot(relX, relY, relZ) || 0.01;
    const relSpeed = Math.min(20, rawRelSpeed);
    const q = 0.5 * AIR_DENSITY * relSpeed * relSpeed * KITE_AREA * 0.16;

    // Aerodynamic lift & drag coefficients scaled by angle of attack (pitch)
    const cl = Math.max(0.15, Math.min(1.45, 0.48 + this.state.pitch * 1.05));
    const cd = 0.18 + 0.32 * cl * cl;

    // Lift tilts sideways when banking (roll) -> authentic kite carving!
    const liftMag = q * cl * (input.pulling ? 1.28 : 1.0);
    const liftY = liftMag * Math.cos(this.state.roll);
    const liftX = liftMag * Math.sin(this.state.roll) * 1.15;

    // Drag along relative wind vector
    const dragMag = q * cd;
    const dragX = (relX / rawRelSpeed) * dragMag;
    const dragY = (relY / rawRelSpeed) * dragMag;
    const dragZ = (relZ / rawRelSpeed) * dragMag;

    // Net acceleration
    const ax = (liftX + dragX) / KITE_MASS;
    const ay = (liftY + dragY - KITE_MASS * GRAVITY) / KITE_MASS;
    const az = dragZ / KITE_MASS;

    // Integrate velocity with aerodynamic damping & speed cap for enjoyable, stable feel
    const damp = Math.max(0, 1 - 2.4 * dt);
    this.state.vel.x = (this.state.vel.x + ax * dt) * damp;
    this.state.vel.y = (this.state.vel.y + ay * dt) * damp;
    this.state.vel.z = (this.state.vel.z + az * dt) * damp;
    const vMag = Math.hypot(this.state.vel.x, this.state.vel.y, this.state.vel.z);
    if (vMag > 18) {
      const s = 18 / vMag;
      this.state.vel.x *= s;
      this.state.vel.y *= s;
      this.state.vel.z *= s;
    }

    // Integrate position
    this.state.pos.x += this.state.vel.x * dt;
    this.state.pos.y += this.state.vel.y * dt;
    this.state.pos.z += this.state.vel.z * dt;

    // Keep kite downwind & above rooftop level
    if (this.state.pos.y < this.anchor.y + 1.8) {
      this.state.pos.y = this.anchor.y + 1.8;
      if (this.state.vel.y < 0) this.state.vel.y = 0;
    }
    if (this.state.pos.z < this.anchor.z + 3.0) {
      this.state.pos.z = this.anchor.z + 3.0;
    }

    // 5. Tether string constraint & tension computation
    const dx = this.state.pos.x - this.anchor.x;
    const dy = this.state.pos.y - this.anchor.y;
    const dz = this.state.pos.z - this.anchor.z;
    const dist = Math.hypot(dx, dy, dz) || 0.01;

    if (dist > this.state.stringLength) {
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;

      // Project kite back onto taut sphere of radius stringLength
      this.state.pos.x = this.anchor.x + nx * this.state.stringLength;
      this.state.pos.y = this.anchor.y + ny * this.state.stringLength;
      this.state.pos.z = this.anchor.z + nz * this.state.stringLength;

      // Remove outward radial velocity
      const radialVel = this.state.vel.x * nx + this.state.vel.y * ny + this.state.vel.z * nz;
      if (radialVel > 0) {
        this.state.vel.x -= nx * radialVel * 0.9;
        this.state.vel.y -= ny * radialVel * 0.9;
        this.state.vel.z -= nz * radialVel * 0.9;
      }

      const rawTension = Math.min(1, (q * 0.14 + (input.pulling ? 0.35 : 0.08)));
      this.state.tension += (rawTension - this.state.tension) * Math.min(1, dt * 8);
    } else {
      this.state.tension *= Math.max(0, 1 - dt * 4);
    }

    this.state.altitude = Math.max(0, Math.round((this.state.pos.y - this.anchor.y) * 10) / 10);
    return this.state;
  }
}

/**
 * Generates catenary-sagged 3D points along the kite string based on current tension.
 */
export function computeSaggedStringPoints(
  anchor: Vec3,
  kitePos: Vec3,
  tension: number,
  segments = 16
): Vec3[] {
  const pts: Vec3[] = [];
  const dist = Math.hypot(kitePos.x - anchor.x, kitePos.y - anchor.y, kitePos.z - anchor.z);
  const maxSag = Math.max(0.15, (1 - Math.min(1, tension)) * dist * 0.16);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const sag = Math.sin(t * Math.PI) * maxSag;
    pts.push({
      x: anchor.x + (kitePos.x - anchor.x) * t,
      y: anchor.y + (kitePos.y - anchor.y) * t - sag,
      z: anchor.z + (kitePos.z - anchor.z) * t,
    });
  }
  return pts;
}
