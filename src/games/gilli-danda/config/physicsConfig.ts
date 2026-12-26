export interface GilliDandaPhysicsConfig {
  // Gilli physical properties
  gilliMass: number;
  gilliLength: number;
  gilliRadius: number;
  gilliTaperLength: number;

  // Danda physical properties
  dandaLength: number;
  dandaRadius: number;

  // World physics
  gravity: number;
  fixedTimestep: number;
  groundFriction: number;
  restitution: number;

  // Damping
  angularDamping: number;
  linearDamping: number;

  // Gameplay impulses & power
  liftImpulse: number;
  liftTorqueScale: number;
  swingImpulse: number;
  minSwingPower: number;
  maxSwingPower: number;
  swingChargeRate: number; // power per second
  contactDetectionRadius: number;
  sweetSpotRadius: number;

  // Interaction & settling thresholds
  interactRange: number;
  settleLinearSpeed: number;
  settleAngularSpeed: number;
  settleHoldTime: number;

  // Spawn & field dimensions
  gilliSpawn: { x: number; y: number; z: number };
  playerSpawn: { x: number; y: number; z: number };
  fieldBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const GILLI_DANDA_PHYSICS_CONFIG: GilliDandaPhysicsConfig = {
  gilliMass: 0.14,
  gilliLength: 0.28,
  gilliRadius: 0.032,
  gilliTaperLength: 0.068,

  dandaLength: 0.96,
  dandaRadius: 0.025,

  gravity: -9.81,
  fixedTimestep: 1 / 60,
  groundFriction: 0.62,
  restitution: 0.36,

  angularDamping: 0.32,
  linearDamping: 0.12,

  liftImpulse: 1.02,
  liftTorqueScale: 0.92,
  swingImpulse: 3.15,
  minSwingPower: 0.35,
  maxSwingPower: 1.0,
  swingChargeRate: 1.15,
  contactDetectionRadius: 0.72,
  sweetSpotRadius: 0.28,

  interactRange: 2.6,
  settleLinearSpeed: 0.22,
  settleAngularSpeed: 0.55,
  settleHoldTime: 0.55,

  gilliSpawn: { x: 0, y: 0.06, z: 0 },
  playerSpawn: { x: -0.95, y: 0, z: -0.85 },
  fieldBounds: { minX: -46, maxX: 46, minZ: -16, maxZ: 92 },
};
