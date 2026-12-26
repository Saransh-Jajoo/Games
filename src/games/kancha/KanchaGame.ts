import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PhysicsAggregate,
  PhysicsShapeType,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import { SceneManager } from '../../engine/SceneManager';
import { PhysicsManager } from '../../engine/PhysicsManager';
import { InputManager } from '../../engine/InputManager';
import { CameraManager } from '../../engine/CameraManager';
import { AudioManager } from '../../engine/AudioManager';
import { CharacterModel } from '../../engine/CharacterModel';
import {
  createAtmosphericSky,
  createDirtPBR,
  createGlassMarblePBR,
  createSandstonePBR,
  createStylizedPBR,
} from '../../engine/MaterialLibrary';
import {
  CharacterCustomization,
  GameMode,
  GameSettings,
  IGameInstance,
  UnifiedHUDState,
} from '../../platform/types';
import { evaluateKanchaShot, KANCHA_RING_RADIUS } from './kanchaRules';
import { MultiplayerClient } from '../../multiplayer/MultiplayerClient';
import { ServerRoomSnapshot } from '../../multiplayer/types';

export interface KanchaGameOptions {
  canvas: HTMLCanvasElement;
  mode: GameMode;
  settings: GameSettings;
  customization: CharacterCustomization;
  onHUDUpdate: (hud: UnifiedHUDState) => void;
  onPauseRequested: () => void;
  onMatchFinished?: (result: {
    score: number;
    bestMetricLabel: string;
    extraAchievementIds: string[];
  }) => void;
  multiplayerClient?: MultiplayerClient | null;
}

interface MarbleEntity {
  id: number;
  mesh: Mesh;
  agg: PhysicsAggregate;
  knockedOut: boolean;
  prevSpeed: number;
}

export class KanchaGame implements IGameInstance {
  private readonly options: KanchaGameOptions;
  private sceneManager!: SceneManager;
  private physicsManager!: PhysicsManager;
  private inputManager!: InputManager;
  private cameraManager!: CameraManager;
  private audioManager!: AudioManager;
  private playerChar!: CharacterModel;
  private shadowGenerator: ShadowGenerator | null = null;

  private strikerMesh!: Mesh;
  private strikerAgg!: PhysicsAggregate;
  private targetMarbles: MarbleEntity[] = [];
  private aimLine!: Mesh;
  private targetRing!: Mesh;

  private settings: GameSettings;
  private phase: 'aiming' | 'rolling' | 'finished' = 'aiming';
  private aimAngle = 0; // radians around +Z
  private calledTargetIdx = 0;
  private isCharging = false;
  private shotPower = 0;
  private settleTimer = 0;
  private rollElapsed = 0;

  private score = 0;
  private shotsTaken = 0;
  private readonly maxShots: number | null;
  private totalKnockedOut = 0;
  private bannerTitle: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private hudAccum = 0;
  private matchReported = false;
  private disposed = false;

  private mpClient: MultiplayerClient | null = null;
  private mpSnapshot: ServerRoomSnapshot | null = null;
  private mpUnsub: (() => void) | null = null;

  private readonly strikerSpawn = new Vector3(0, 0.14, -3.2);

  constructor(options: KanchaGameOptions) {
    this.options = options;
    this.settings = { ...options.settings };
    this.maxShots = options.mode === 'challenge' ? 8 : null;
    this.mpClient = options.multiplayerClient ?? null;
  }

  public async init(): Promise<void> {
    this.sceneManager = new SceneManager(this.options.canvas, this.settings.shadowQuality);
    this.physicsManager = new PhysicsManager(this.sceneManager.scene);
    await this.physicsManager.init(-9.81, 1 / 60);

    this.audioManager = new AudioManager();
    this.audioManager.setSettings(
      this.settings.soundEnabled,
      this.settings.soundVolume,
      this.settings.ambienceEnabled
    );

    this.buildCourtyardEnvironment();
    this.spawnMarbles();

    this.playerChar = new CharacterModel(
      this.sceneManager.scene,
      'kanchaPlayer',
      this.options.customization,
      {
        shadowGenerator: this.shadowGenerator,
        spawnPos: new Vector3(-1.35, 0, -4.15),
      }
    );
    this.playerChar.setPositionAndYaw(new Vector3(-1.35, 0, -4.15), 0.35);

    this.cameraManager = new CameraManager(this.sceneManager.scene);
    this.cameraManager.applyGameProfile('kancha');
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);
    this.cameraManager.alignBehindYaw(this.playerChar.getYaw());

    this.inputManager = new InputManager(this.options.canvas, {
      onLift: () => this.cycleTargetMarble(),
      onInteract: () => this.cycleTargetMarble(),
      onCycleTarget: () => this.cycleTargetMarble(),
      onReset: () => this.resetAttempt(),
      onPause: () => this.options.onPauseRequested(),
      onSwingChargeStart: () => this.startCharge(),
      onSwingRelease: () => this.releaseShot(),
      onCameraDelta: (dx, dy) => this.cameraManager.rotateBy(dx, dy),
      onCameraZoom: (delta) => this.cameraManager.zoomBy(delta),
    });

    if (this.options.mode === 'multiplayer' && this.mpClient) {
      this.mpUnsub = this.mpClient.onSnapshot((snap) => {
        this.mpSnapshot = snap;
        this.emitHUD();
      });
      this.mpSnapshot = this.mpClient.getLatestSnapshot();
    }

    this.showBanner('KANCHA COURTYARD', 'Aim with A/D, cycle target with E, Hold & Release LMB to flick!', 2.6);
    this.sceneManager.onFrame((dt) => this.update(dt));
    this.emitHUD();
  }

  private buildCourtyardEnvironment(): void {
    const scene = this.sceneManager.scene;
    createAtmosphericSky(scene, {
      topHex: '#1D6DC2',
      midHex: '#6EC0F8',
      horizonHex: '#FFE8C4',
    });

    const hemi = new HemisphericLight('kanchaHemi', new Vector3(0.2, 1, 0.1), scene);
    hemi.intensity = 0.78;
    hemi.diffuse = new Color3(1, 0.97, 0.92);

    const sun = new DirectionalLight('kanchaSun', new Vector3(-0.45, -0.85, 0.25).normalize(), scene);
    sun.position = new Vector3(14, 24, -10);
    sun.intensity = 1.15;

    const mapSize = this.settings.shadowQuality === 'high' ? 2048 : this.settings.shadowQuality === 'medium' ? 1024 : 512;
    this.shadowGenerator = new ShadowGenerator(mapSize, sun);
    this.shadowGenerator.useBlurExponentialShadowMap = this.settings.shadowQuality !== 'low';

    // Sandstone courtyard floor
    const courtyard = MeshBuilder.CreateBox('courtyardFloor', { width: 28, height: 1, depth: 28 }, scene);
    courtyard.position = new Vector3(0, -0.5, 0);
    courtyard.material = createSandstonePBR(scene, 'kanchaSandstone', 8, 8);
    courtyard.receiveShadows = true;
    this.physicsManager.createBody(courtyard, PhysicsShapeType.BOX, {
      mass: 0,
      friction: 0.42,
      restitution: 0.55,
    });

    // Packed earthen circle surface in the center
    const dirtPad = MeshBuilder.CreateCylinder('kanchaDirtPad', { diameter: 7.4, height: 0.015, tessellation: 32 }, scene);
    dirtPad.position = new Vector3(0, 0.008, 0);
    dirtPad.material = createDirtPBR(scene, 'kanchaCenterDirt', 3, 3);
    dirtPad.receiveShadows = true;

    // White chalk target ring
    const chalkMat = new StandardMaterial('kanchaChalkMat', scene);
    chalkMat.emissiveColor = new Color3(0.95, 0.94, 0.88);
    chalkMat.diffuseColor = new Color3(1, 1, 1);

    const ring = MeshBuilder.CreateTorus(
      'kanchaChalkRing',
      { diameter: KANCHA_RING_RADIUS * 2, thickness: 0.05, tessellation: 42 },
      scene
    );
    ring.position = new Vector3(0, 0.025, 0);
    ring.material = chalkMat;

    // Shooting baseline
    const baseLine = MeshBuilder.CreateBox('kanchaBaseline', { width: 4.4, height: 0.02, depth: 0.07 }, scene);
    baseLine.position = new Vector3(0, 0.02, -3.2);
    baseLine.material = chalkMat;

    // Traditional courtyard perimeter walls & decorative terracotta pots
    const wallMat = createStylizedPBR(scene, 'courtyardWallMat', new Color3(0.93, 0.82, 0.64), 0.85);
    const roofTrimMat = createStylizedPBR(scene, 'courtyardRoofMat', new Color3(0.74, 0.28, 0.16), 0.8);

    const walls: Array<[number, number, number, number]> = [
      [0, 10.5, 22, 0.7],
      [0, -10.5, 22, 0.7],
      [-11, 0, 0.7, 22],
      [11, 0, 0.7, 22],
    ];
    walls.forEach(([wx, wz, ww, wd], i) => {
      const w = MeshBuilder.CreateBox(`courtyardWall_${i}`, { width: ww, height: 3.2, depth: wd }, scene);
      w.position = new Vector3(wx, 1.6, wz);
      w.material = wallMat;
      w.receiveShadows = true;
      this.shadowGenerator?.addShadowCaster(w, true);
      this.physicsManager.createBody(w, PhysicsShapeType.BOX, { mass: 0, friction: 0.5, restitution: 0.6 });

      const cap = MeshBuilder.CreateBox(`courtyardWallCap_${i}`, { width: ww + 0.25, height: 0.25, depth: wd + 0.25 }, scene);
      cap.position = new Vector3(wx, 3.3, wz);
      cap.material = roofTrimMat;
    });

    // Potted courtyard plants in the 4 corners
    const potMat = createStylizedPBR(scene, 'potMat', new Color3(0.76, 0.34, 0.18), 0.75);
    const leafMat = createStylizedPBR(scene, 'leafMat', new Color3(0.18, 0.56, 0.24), 0.75);
    [[-8.5, 8.5], [8.5, 8.5], [-8.5, -8.5], [8.5, -8.5]].forEach(([px, pz], idx) => {
      const pot = MeshBuilder.CreateCylinder(`pot_${idx}`, { diameterTop: 0.9, diameterBottom: 0.6, height: 0.8, tessellation: 10 }, scene);
      pot.position = new Vector3(px, 0.4, pz);
      pot.material = potMat;
      const bush = MeshBuilder.CreateIcoSphere(`bush_${idx}`, { radius: 0.72, subdivisions: 1 }, scene);
      bush.position = new Vector3(px, 1.15, pz);
      bush.material = leafMat;
      this.shadowGenerator?.addShadowCaster(bush, true);
    });

    // Glowing aim trajectory line
    this.aimLine = MeshBuilder.CreateBox('kanchaAimLine', { width: 0.055, height: 0.015, depth: 3.6 }, scene);
    const aimMat = new StandardMaterial('kanchaAimMat', scene);
    aimMat.emissiveColor = new Color3(1, 0.78, 0.18);
    aimMat.alpha = 0.82;
    this.aimLine.material = aimMat;
    this.aimLine.isPickable = false;

    // Highlight ring around selected target marble
    this.targetRing = MeshBuilder.CreateTorus('kanchaTargetRing', { diameter: 0.42, thickness: 0.03, tessellation: 20 }, scene);
    const tMat = new StandardMaterial('kanchaTargetMat', scene);
    tMat.emissiveColor = new Color3(0.15, 0.95, 0.65);
    this.targetRing.material = tMat;
  }

  private spawnMarbles(): void {
    const scene = this.sceneManager.scene;

    // Striker marble (slightly larger & heavier obsidian-gold glass)
    this.strikerMesh = MeshBuilder.CreateSphere('kanchaStriker', { diameter: 0.28, segments: 20 }, scene);
    this.strikerMesh.position.copyFrom(this.strikerSpawn);
    this.strikerMesh.material = createGlassMarblePBR(
      scene,
      'strikerGlass',
      new Color3(0.12, 0.14, 0.2),
      new Color3(1.0, 0.76, 0.18)
    );
    this.shadowGenerator?.addShadowCaster(this.strikerMesh, true);
    this.strikerAgg = this.physicsManager.createBody(this.strikerMesh, PhysicsShapeType.SPHERE, {
      mass: 0.05,
      friction: 0.36,
      restitution: 0.86,
      linearDamping: 0.34,
      angularDamping: 0.38,
    });

    // 9 vibrant target marbles arranged inside the chalk ring
    const palette: Array<[Color3, Color3]> = [
      [new Color3(0.08, 0.68, 0.45), new Color3(0.85, 1, 0.9)],
      [new Color3(0.88, 0.2, 0.22), new Color3(1, 0.88, 0.4)],
      [new Color3(0.12, 0.48, 0.92), new Color3(0.75, 0.95, 1)],
      [new Color3(0.95, 0.62, 0.1), new Color3(1, 0.95, 0.75)],
      [new Color3(0.58, 0.25, 0.85), new Color3(0.95, 0.75, 1)],
      [new Color3(0.08, 0.72, 0.78), new Color3(0.95, 1, 1)],
    ];

    const coords: Array<[number, number]> = [
      [0, 0],
      [0.46, 0.28],
      [-0.46, 0.28],
      [0.46, -0.32],
      [-0.46, -0.32],
      [0, 0.68],
      [0, -0.68],
      [0.86, 0],
      [-0.86, 0],
    ];

    this.targetMarbles = coords.map(([mx, mz], idx) => {
      const mesh = MeshBuilder.CreateSphere(`targetMarble_${idx}`, { diameter: 0.24, segments: 18 }, scene);
      mesh.position = new Vector3(mx, 0.13, mz);
      const [c1, c2] = palette[idx % palette.length];
      mesh.material = createGlassMarblePBR(scene, `marbleMat_${idx}`, c1, c2);
      this.shadowGenerator?.addShadowCaster(mesh, true);

      const agg = this.physicsManager.createBody(mesh, PhysicsShapeType.SPHERE, {
        mass: 0.032,
        friction: 0.36,
        restitution: 0.86,
        linearDamping: 0.34,
        angularDamping: 0.38,
      });

      return { id: idx, mesh, agg, knockedOut: false, prevSpeed: 0 };
    });
  }

  private cycleTargetMarble(): void {
    const alive = this.targetMarbles.filter((m) => !m.knockedOut);
    if (alive.length === 0) return;
    this.calledTargetIdx = (this.calledTargetIdx + 1) % alive.length;
    const target = alive[this.calledTargetIdx];
    // Gently point aim toward the selected target marble
    const dx = target.mesh.position.x - this.strikerSpawn.x;
    const dz = target.mesh.position.z - this.strikerSpawn.z;
    this.aimAngle = Math.atan2(dx, dz);
    this.audioManager.playUIClick();
    this.emitHUD();
  }

  private startCharge(): void {
    if (this.phase !== 'aiming') return;
    this.isCharging = true;
    this.shotPower = 0.2;
  }

  private releaseShot(): void {
    if (!this.isCharging || this.phase !== 'aiming') return;
    this.isCharging = false;
    const power = Math.max(0.2, Math.min(1.0, this.shotPower));
    this.shotPower = 0;

    const dir = new Vector3(Math.sin(this.aimAngle), 0, Math.cos(this.aimAngle)).normalize();
    const speed = 5.5 + power * 13.5;

    this.strikerAgg.body.setLinearVelocity(dir.scale(speed));
    // Authentic forward rolling topspin (omega = v / r around right axis)
    const spinAxis = new Vector3(dir.z, 0, -dir.x);
    this.strikerAgg.body.setAngularVelocity(spinAxis.scale(speed / 0.14));

    this.playerChar.triggerThrow();
    this.audioManager.playSwingWhoosh(power);
    this.phase = 'rolling';
    this.rollElapsed = 0;
    this.settleTimer = 0;
    this.shotsTaken += 1;
    this.emitHUD();
  }

  public start(): void {
    this.sceneManager.startRenderLoop();
  }

  public pause(): void {
    this.sceneManager.setPaused(true);
    this.inputManager.setEnabled(false);
  }

  public resume(): void {
    this.sceneManager.setPaused(false);
    this.inputManager.setEnabled(true);
  }

  public getInputManager(): InputManager {
    return this.inputManager;
  }

  public applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.audioManager?.setSettings(settings.soundEnabled, settings.soundVolume, settings.ambienceEnabled);
    this.cameraManager?.setSensitivity(settings.cameraSensitivity);
  }

  public resetAttempt(): void {
    if (this.phase === 'finished') {
      this.restartMode();
      return;
    }
    this.resetStrikerToBaseline();
    this.phase = 'aiming';
    this.emitHUD();
  }

  public restartMode(): void {
    this.score = 0;
    this.shotsTaken = 0;
    this.totalKnockedOut = 0;
    this.matchReported = false;
    this.phase = 'aiming';
    this.aimAngle = 0;
    this.resetStrikerToBaseline();

    const coords: Array<[number, number]> = [
      [0, 0], [0.46, 0.28], [-0.46, 0.28], [0.46, -0.32], [-0.46, -0.32],
      [0, 0.68], [0, -0.68], [0.86, 0], [-0.86, 0],
    ];
    this.targetMarbles.forEach((m, i) => {
      m.knockedOut = false;
      m.agg.body.disablePreStep = false;
      m.mesh.position.set(coords[i][0], 0.13, coords[i][1]);
      m.agg.body.setLinearVelocity(Vector3.Zero());
      m.agg.body.setAngularVelocity(Vector3.Zero());
    });
    this.showBanner('NEW KANCHA ROUND', 'Knock target marbles outside the chalk ring!', 2.0);
    this.emitHUD();
  }

  private resetStrikerToBaseline(): void {
    this.strikerAgg.body.disablePreStep = false;
    this.strikerMesh.position.copyFrom(this.strikerSpawn);
    this.strikerAgg.body.setLinearVelocity(Vector3.Zero());
    this.strikerAgg.body.setAngularVelocity(Vector3.Zero());
  }

  private showBanner(title: string, sub: string, duration: number): void {
    this.bannerTitle = title;
    this.bannerSubtext = sub;
    this.bannerTimer = duration;
  }

  private update(dt: number): void {
    if (this.disposed) return;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerTitle = null;
        this.bannerSubtext = null;
      }
    }

    const move = this.inputManager.getMoveVector();
    const camFwd = this.cameraManager.getForwardXZ();
    const camRight = this.cameraManager.getRightXZ();
    const aimDir = new Vector3(Math.sin(this.aimAngle), 0, Math.cos(this.aimAngle));

    if (this.phase === 'aiming') {
      this.aimAngle = Math.max(-0.95, Math.min(0.95, this.aimAngle + move.x * dt * 1.15));
      if (this.isCharging) {
        this.shotPower = Math.min(1.0, this.shotPower + dt * 0.95);
      }
      const playerPos = this.playerChar.getPosition();
      this.playerChar.facePoint(playerPos.add(aimDir.scale(3.5)));
    }

    // Update aim line & called target indicator
    this.aimLine.isVisible = this.phase === 'aiming';
    if (this.phase === 'aiming') {
      const dir = new Vector3(Math.sin(this.aimAngle), 0, Math.cos(this.aimAngle));
      this.aimLine.position = this.strikerSpawn.add(dir.scale(1.85));
      this.aimLine.position.y = 0.03;
      this.aimLine.rotation.y = this.aimAngle;
    }

    const alive = this.targetMarbles.filter((m) => !m.knockedOut);
    if (alive.length > 0) {
      const focus = alive[this.calledTargetIdx % alive.length];
      this.targetRing.isVisible = true;
      this.targetRing.position.set(focus.mesh.position.x, 0.03, focus.mesh.position.z);
    } else {
      this.targetRing.isVisible = false;
    }

    // Track rolling marbles & detect glass clinks
    if (this.phase === 'rolling') {
      this.rollElapsed += dt;
      let maxSpeed = 0;

      const sVel = Vector3.Zero();
      this.strikerAgg.body.getLinearVelocityToRef(sVel);
      maxSpeed = Math.max(maxSpeed, sVel.length());

      for (const m of this.targetMarbles) {
        const v = Vector3.Zero();
        m.agg.body.getLinearVelocityToRef(v);
        const spd = v.length();
        if (spd - m.prevSpeed > 1.4) {
          this.audioManager.playMarbleClink(Math.min(1, spd / 8));
        }
        m.prevSpeed = spd;
        maxSpeed = Math.max(maxSpeed, spd);
      }

      if (maxSpeed < 0.14 || this.rollElapsed > 6.0) {
        this.settleTimer += dt;
      } else {
        this.settleTimer = 0;
      }

      if (this.settleTimer >= 0.45) {
        this.finishRollingShot();
      }
    }

    const playerFocus = this.playerChar.getPosition();
    const ringFocus = new Vector3(0, 0.25, 0.8);
    const focusPos = this.phase === 'rolling' ? this.strikerMesh.position.clone() : playerFocus;
    const lookPos =
      this.phase === 'rolling'
        ? this.strikerMesh.position
        : ringFocus.add(aimDir.scale(0.6));
    this.cameraManager.update(dt, focusPos, lookPos, this.isCharging);

    if (this.phase === 'aiming' && (move.x !== 0 || move.z !== 0)) {
      this.playerChar.moveLocal(
        dt,
        move.x,
        move.z,
        move.isRunning,
        camFwd,
        camRight,
        { minX: -12, maxX: 12, minZ: -12, maxZ: 12 }
      );
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHUD();
    }
  }

  private finishRollingShot(): void {
    const alive = this.targetMarbles.filter((m) => !m.knockedOut);
    const calledId = alive.length > 0 ? alive[this.calledTargetIdx % alive.length].id : null;

    const outcome = evaluateKanchaShot(
      this.targetMarbles.map((m) => ({
        id: m.id,
        x: m.mesh.position.x,
        z: m.mesh.position.z,
        knockedOut: m.knockedOut,
      })),
      calledId,
      this.settings.regionalRuleSet
    );

    for (const id of outcome.newlyKnockedOutIds) {
      const m = this.targetMarbles.find((x) => x.id === id);
      if (m) m.knockedOut = true;
    }

    this.totalKnockedOut += outcome.newlyKnockedOutIds.length;
    this.score += outcome.pointsEarned;

    if (this.options.mode === 'multiplayer' && this.mpClient) {
      this.mpClient.sendGameAction('kancha_shot_result', {
        knockedOut: outcome.newlyKnockedOutIds.length,
        points: outcome.pointsEarned,
      });
    }

    if (outcome.newlyKnockedOutIds.length > 0) {
      this.audioManager.playScoreChime(outcome.calledTargetKnockedOut);
      this.showBanner(
        `+${outcome.pointsEarned} PTS!`,
        `${outcome.newlyKnockedOutIds.length} marble${outcome.newlyKnockedOutIds.length > 1 ? 's' : ''} knocked out of the ring!`,
        2.0
      );
    } else {
      this.showBanner('NO KNOCKOUT', 'Adjust angle or flick power and try again!', 1.5);
    }

    const remaining = this.targetMarbles.filter((m) => !m.knockedOut).length;
    const outOfShots = this.maxShots !== null && this.shotsTaken >= this.maxShots;

    if (remaining === 0 || outOfShots) {
      this.phase = 'finished';
      if (!this.matchReported) {
        this.matchReported = true;
        this.options.onMatchFinished?.({
          score: this.score,
          bestMetricLabel: `${this.totalKnockedOut}/9 marbles cleared`,
          extraAchievementIds: this.score >= 300 ? ['kancha_sharpshooter'] : [],
        });
      }
    } else {
      this.resetStrikerToBaseline();
      this.phase = 'aiming';
    }
    this.emitHUD();
  }

  private emitHUD(): void {
    if (this.disposed) return;
    const remaining = this.targetMarbles.filter((m) => !m.knockedOut).length;

    const hud: UnifiedHUDState = {
      gameId: 'kancha',
      mode: this.options.mode,
      phaseLabel:
        this.phase === 'aiming'
          ? 'Aim & Flick Striker'
          : this.phase === 'rolling'
          ? 'Marbles Rolling...'
          : 'Circle Challenge Complete',
      score: this.score,
      attemptLabel: this.maxShots ? `${this.shotsTaken} / ${this.maxShots}` : `#${this.shotsTaken + 1}`,
      primaryMetricLabel: 'Cleared',
      primaryMetricValue: `${this.totalKnockedOut} / 9`,
      secondaryMetricLabel: 'In Ring',
      secondaryMetricValue: `${remaining}`,
      timerSeconds: null,
      powerRatio: this.shotPower,
      powerLabel: 'Flick Power',
      isCharging: this.isCharging,
      liveBanner: this.bannerTitle,
      bannerSubtext: this.bannerSubtext,
      contextualHint:
        this.phase === 'aiming'
          ? 'Use A/D to aim, E to lock target marble, Hold & Release LMB to flick!'
          : 'Watching Havok marble collisions and knockouts...',
      fps: this.sceneManager.getFps(),
      isMatchComplete: this.phase === 'finished',
      matchSummaryTitle: remaining === 0 ? 'Ring Cleared!' : 'Kancha Challenge Complete!',
      matchSummaryRows: [
        { label: 'Marbles Knocked Out', value: `${this.totalKnockedOut} / 9`, highlight: true },
        { label: 'Shots Taken', value: `${this.shotsTaken}` },
        { label: 'Total Score', value: `${this.score} pts`, highlight: true },
      ],
      xpEarned: Math.max(25, Math.round(this.score * 0.15) + 25),
      multiplayer: null,
    };

    this.options.onHUDUpdate(hud);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mpUnsub?.();
    this.inputManager?.dispose();
    this.playerChar?.dispose();
    this.cameraManager?.dispose();
    this.physicsManager?.dispose();
    this.audioManager?.dispose();
    this.sceneManager?.dispose();
  }
}
