import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PhysicsAggregate,
  PhysicsMotionType,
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
  createStylizedPBR,
} from '../../engine/MaterialLibrary';
import {
  CharacterCustomization,
  GameMode,
  GameSettings,
  IGameInstance,
  UnifiedHUDState,
} from '../../platform/types';
import { computeLagoriRoundScore, getStartingLivesForRuleSet } from './lagoriRules';
import { MultiplayerClient } from '../../multiplayer/MultiplayerClient';

export interface LagoriGameOptions {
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

interface StoneEntity {
  index: number;
  diameter: number;
  height: number;
  mesh: Mesh;
  marker: Mesh;
  agg: PhysicsAggregate;
  state: 'stacked' | 'scattered' | 'carried';
}

export class LagoriGame implements IGameInstance {
  private readonly options: LagoriGameOptions;
  private sceneManager!: SceneManager;
  private physicsManager!: PhysicsManager;
  private inputManager!: InputManager;
  private cameraManager!: CameraManager;
  private audioManager!: AudioManager;
  private shadowGenerator: ShadowGenerator | null = null;

  private player!: CharacterModel;
  private aiDefender: CharacterModel | null = null;
  private stones: StoneEntity[] = [];
  private ballMesh!: Mesh;
  private ballAgg!: PhysicsAggregate;
  private stackPadGlow!: Mesh;

  private settings: GameSettings;
  private phase: 'throw' | 'rebuild' | 'finished' = 'throw';
  private isCharging = false;
  private throwPower = 0;
  private throwsUsed = 0;
  private carriedStoneIndex: number | null = null;
  private stonesRestacked = 0;
  private lives = 3;
  private timeRemaining = 90;
  private score = 0;
  private wonRound = false;

  // AI Defender state
  private aiThrowCooldown = 2.4;
  private aiBallInFlight = false;
  private tagImmunityTimer = 0;

  private bannerTitle: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private hudAccum = 0;
  private matchReported = false;
  private disposed = false;

  private towerAwakened = false;
  private ballInFlight = false;

  private readonly bounds = { minX: -18, maxX: 18, minZ: -18, maxZ: 18 };
  private readonly throwLineZ = -8.2;
  private readonly towerCenter = new Vector3(0, 0.72, 0);
  private readonly stackPad = new Vector3(0, 0.35, 0);

  constructor(options: LagoriGameOptions) {
    this.options = options;
    this.settings = { ...options.settings };
    this.lives = getStartingLivesForRuleSet(options.settings.regionalRuleSet);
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

    this.buildPlayground();
    this.spawnStonesAndBall();

    this.player = new CharacterModel(
      this.sceneManager.scene,
      'lagoriPlayer',
      this.options.customization,
      {
        shadowGenerator: this.shadowGenerator,
        spawnPos: new Vector3(0, 0, -8.9),
      }
    );
    this.player.setPositionAndYaw(new Vector3(0, 0, -8.9), 0);

    if (this.options.mode === 'ai' || this.options.mode === 'challenge') {
      this.aiDefender = new CharacterModel(
        this.sceneManager.scene,
        'lagoriDefender',
        {
          playerName: 'Vikram (AI)',
          kurtaColor: '#0E7490',
          accentColor: '#FDE047',
          trouserColor: '#E5E7EB',
          skinTone: '#B57B52',
          headgear: 'cap',
        },
        {
          shadowGenerator: this.shadowGenerator,
          showNameplate: true,
          spawnPos: new Vector3(0, 0, 8.5),
        }
      );
      this.aiDefender.setPositionAndYaw(new Vector3(0, 0, 8.5), Math.PI);
    }

    this.cameraManager = new CameraManager(this.sceneManager.scene);
    this.cameraManager.applyGameProfile('lagori');
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);
    this.cameraManager.snapBehind(this.player.getPosition(), 0);
    this.syncStackedStones(true);
    this.attachBallToPlayer();

    this.inputManager = new InputManager(this.options.canvas, {
      onLift: () => this.player.triggerJump(),
      onInteract: () => this.handleInteractStone(),
      onReset: () => this.resetAttempt(),
      onPause: () => this.options.onPauseRequested(),
      onSwingChargeStart: () => {
        if (this.phase === 'throw') {
          this.isCharging = true;
          this.throwPower = 0.25;
        }
      },
      onSwingRelease: () => this.releaseBallThrow(),
      onCameraDelta: (dx, dy) => this.cameraManager.rotateBy(dx, dy),
      onCameraZoom: (delta) => this.cameraManager.zoomBy(delta),
    });

    this.showBanner('LAGORI — 7 STONES', 'Hold & release Left Click to shatter the stone tower!', 2.5);
    this.sceneManager.onFrame((dt) => this.update(dt));
    this.emitHUD();
  }

  private buildPlayground(): void {
    const scene = this.sceneManager.scene;
    createAtmosphericSky(scene, {
      topHex: '#1C70CC',
      midHex: '#63B8F6',
      horizonHex: '#FBE5BE',
    });

    const hemi = new HemisphericLight('lagoriHemi', new Vector3(0.1, 1, 0.2), scene);
    hemi.intensity = 0.76;
    const sun = new DirectionalLight('lagoriSun', new Vector3(-0.45, -0.85, 0.28).normalize(), scene);
    sun.position = new Vector3(24, 38, -18);
    sun.intensity = 1.15;

    const mapSize = this.settings.shadowQuality === 'high' ? 2048 : this.settings.shadowQuality === 'medium' ? 1024 : 512;
    this.shadowGenerator = new ShadowGenerator(mapSize, sun);
    this.shadowGenerator.useBlurExponentialShadowMap = this.settings.shadowQuality !== 'low';

    // Dirt community playground ground
    const ground = MeshBuilder.CreateBox('lagoriGround', { width: 90, height: 1, depth: 90 }, scene);
    ground.position = new Vector3(0, -0.5, 0);
    ground.material = createDirtPBR(scene, 'lagoriDirt', 10, 10);
    ground.receiveShadows = true;
    this.physicsManager.createBody(ground, PhysicsShapeType.BOX, {
      mass: 0,
      friction: 0.65,
      restitution: 0.35,
    });

    // Chalk throwing line & central stacking pad
    const chalkMat = new StandardMaterial('lagoriChalk', scene);
    chalkMat.emissiveColor = new Color3(0.95, 0.94, 0.88);

    const throwLine = MeshBuilder.CreateBox('lagoriThrowLine', { width: 12, height: 0.02, depth: 0.14 }, scene);
    throwLine.position = new Vector3(0, 0.02, -8.2);
    throwLine.material = chalkMat;

    const padRing = MeshBuilder.CreateTorus('lagoriPadRing', { diameter: 1.5, thickness: 0.07, tessellation: 28 }, scene);
    padRing.position = new Vector3(0, 0.03, 0);
    padRing.material = chalkMat;

    this.stackPadGlow = MeshBuilder.CreateTorus('lagoriPadGlow', { diameter: 1.85, thickness: 0.06, tessellation: 28 }, scene);
    this.stackPadGlow.position = new Vector3(0, 0.06, 0);
    const glowMat = new StandardMaterial('lagoriGlowMat', scene);
    glowMat.emissiveColor = new Color3(1.0, 0.72, 0.15);
    glowMat.alpha = 0.75;
    this.stackPadGlow.material = glowMat;
    this.stackPadGlow.isVisible = false;

    // Boundary posts & surrounding trees
    const trunkMat = createStylizedPBR(scene, 'lagoriTrunk', new Color3(0.42, 0.27, 0.15), 0.9);
    const leafMat = createStylizedPBR(scene, 'lagoriLeaf', new Color3(0.2, 0.55, 0.22), 0.8);
    const treePts: Array<[number, number]> = [
      [-23, -18], [23, -18], [-24, 0], [24, 0], [-23, 19], [23, 19], [0, 24],
    ];
    treePts.forEach(([tx, tz], i) => {
      const trunk = MeshBuilder.CreateCylinder(`lTreeT_${i}`, { diameterTop: 0.45, diameterBottom: 0.85, height: 4.5, tessellation: 7 }, scene);
      trunk.position = new Vector3(tx, 2.25, tz);
      trunk.material = trunkMat;
      const crown = MeshBuilder.CreateIcoSphere(`lTreeC_${i}`, { radius: 2.6, subdivisions: 1 }, scene);
      crown.position = new Vector3(tx, 5.1, tz);
      crown.scaling = new Vector3(1.15, 0.8, 1.15);
      crown.material = leafMat;
      this.shadowGenerator?.addShadowCaster(crown, true);
    });
  }

  private spawnStonesAndBall(): void {
    const scene = this.sceneManager.scene;
    const stoneColors = [
      new Color3(0.55, 0.48, 0.42),
      new Color3(0.62, 0.53, 0.45),
      new Color3(0.5, 0.46, 0.43),
      new Color3(0.66, 0.55, 0.44),
      new Color3(0.52, 0.47, 0.41),
      new Color3(0.64, 0.56, 0.47),
      new Color3(0.76, 0.58, 0.34), // distinctive top stone
    ];

    const markerMat = new StandardMaterial('lagoriStoneMarkerMat', scene);
    markerMat.emissiveColor = new Color3(1.0, 0.78, 0.15);
    markerMat.alpha = 0.85;

    let yCursor = 0;
    for (let i = 0; i < 7; i++) {
      const diameter = 0.62 - i * 0.055;
      const height = 0.11;
      const mesh = MeshBuilder.CreateCylinder(
        `lagoriStone_${i}`,
        { diameter, height, tessellation: 8 },
        scene
      );
      mesh.position = new Vector3(0, yCursor + height / 2 + 0.005, 0);
      yCursor += height + 0.004;
      mesh.material = createStylizedPBR(scene, `stoneMat_${i}`, stoneColors[i], 0.88);
      this.shadowGenerator?.addShadowCaster(mesh, true);

      const marker = MeshBuilder.CreateTorus(
        `lagoriStoneMarker_${i}`,
        { diameter: diameter + 0.42, thickness: 0.055, tessellation: 20 },
        scene
      );
      marker.material = markerMat;
      marker.isVisible = false;

      const agg = this.physicsManager.createBody(mesh, PhysicsShapeType.CYLINDER, {
        mass: 0.38 - i * 0.028,
        friction: 0.82,
        restitution: 0.15,
        linearDamping: 0.55,
        angularDamping: 0.6,
        motionType: PhysicsMotionType.ANIMATED,
      });
      agg.body.disablePreStep = true;

      this.stones.push({ index: i, diameter, height, mesh, marker, agg, state: 'stacked' });
    }

    // Bright rubber Lagori ball
    this.ballMesh = MeshBuilder.CreateSphere('lagoriBall', { diameter: 0.28, segments: 14 }, scene);
    this.ballMesh.position = new Vector3(0.45, 1.1, -8.8);
    this.ballMesh.material = createStylizedPBR(scene, 'lagoriBallMat', new Color3(0.92, 0.18, 0.16), 0.45);
    this.shadowGenerator?.addShadowCaster(this.ballMesh, true);
    this.ballAgg = this.physicsManager.createBody(this.ballMesh, PhysicsShapeType.SPHERE, {
      mass: 0.38,
      friction: 0.5,
      restitution: 0.62,
      linearDamping: 0.12,
      angularDamping: 0.2,
    });
    this.ballAgg.body.setMotionType(PhysicsMotionType.ANIMATED);
    this.ballAgg.body.disablePreStep = true;
  }

  private getThrowAimDirection(pPos: Vector3): Vector3 {
    const camFwd = this.cameraManager.getForwardXZ();
    const toTower = this.towerCenter.subtract(pPos);
    toTower.y = 0;
    if (toTower.lengthSquared() < 0.01) {
      return camFwd;
    }
    toTower.normalize();
    const blend = this.isCharging ? 0.42 : 0.28;
    return Vector3.Lerp(camFwd, toTower, blend).normalize();
  }

  private attachBallToPlayer(charging = false): void {
    const pPos = this.player.getPosition();
    const fwd = this.getThrowAimDirection(pPos);
    const side = new Vector3(fwd.z, 0, -fwd.x);
    const offset = charging
      ? fwd.scale(0.35).add(side.scale(-0.22))
      : fwd.scale(0.18).add(side.scale(-0.28));
    this.ballAgg.body.setMotionType(PhysicsMotionType.ANIMATED);
    this.ballAgg.body.disablePreStep = true;
    this.ballAgg.body.setLinearVelocity(Vector3.Zero());
    this.ballAgg.body.setAngularVelocity(Vector3.Zero());
    this.ballMesh.position.copyFrom(pPos.add(new Vector3(0, charging ? 1.28 : 1.05, 0)).add(offset));
  }

  private releaseBallThrow(): void {
    if (!this.isCharging || this.phase !== 'throw') return;
    this.isCharging = false;
    const power = Math.max(0.3, Math.min(1.0, this.throwPower));
    this.throwPower = 0;
    this.throwsUsed += 1;

    const pPos = this.player.getPosition();
    const aimDir = this.getThrowAimDirection(pPos);
    const launchPos = pPos.add(new Vector3(0, 1.32, 0)).add(aimDir.scale(0.55));

    const throwDir = aimDir
      .add(new Vector3(0, 0.11 + power * 0.08, 0))
      .normalize();
    const speed = 14 + power * 16;

    this.ballAgg.body.setMotionType(PhysicsMotionType.DYNAMIC);
    this.ballAgg.body.disablePreStep = false;
    this.ballMesh.position.copyFrom(launchPos);
    this.ballAgg.body.setLinearVelocity(throwDir.scale(speed));
    this.ballAgg.body.setAngularVelocity(new Vector3(6, 2, -4));
    this.ballInFlight = true;

    this.player.triggerThrow();
    this.audioManager.playSwingWhoosh(power);
    this.emitHUD();
  }

  private handleInteractStone(): void {
    if (this.phase !== 'rebuild') return;
    const pPos = this.player.getPosition();

    // If carrying a stone and close to the central stacking pad, place it!
    if (this.carriedStoneIndex !== null) {
      const distToPad = Math.hypot(pPos.x, pPos.z);
      if (distToPad <= 2.75) {
        const stone = this.stones[this.carriedStoneIndex];
        stone.state = 'stacked';
        const stackY = this.stonesRestacked * 0.115 + 0.06;
        stone.agg.body.setMotionType(PhysicsMotionType.ANIMATED);
        stone.agg.body.disablePreStep = true;
        stone.mesh.position.set(0, stackY, 0);
        stone.mesh.rotationQuaternion = null;
        stone.mesh.rotation.set(0, 0, 0);
        this.carriedStoneIndex = null;
        this.stonesRestacked += 1;
        this.player.triggerInteract();
        this.audioManager.playTipLift();

        if (this.stonesRestacked >= 7) {
          this.completeRound(true);
        } else {
          this.showBanner(
            `STONE ${this.stonesRestacked} / 7 STACKED!`,
            'Grab the next scattered stone and dodge the ball!',
            1.3
          );
        }
        this.emitHUD();
      }
      return;
    }

    // Otherwise pick up the closest scattered stone within 2.5m
    let closest: StoneEntity | null = null;
    let bestD = 3.1;
    for (const s of this.stones) {
      if (s.state !== 'scattered') continue;
      const d = Math.hypot(pPos.x - s.mesh.position.x, pPos.z - s.mesh.position.z);
      if (d < bestD) {
        bestD = d;
        closest = s;
      }
    }

    if (closest) {
      closest.state = 'carried';
      closest.marker.isVisible = false;
      closest.agg.body.setMotionType(PhysicsMotionType.ANIMATED);
      closest.agg.body.disablePreStep = true;
      closest.agg.body.setLinearVelocity(Vector3.Zero());
      closest.agg.body.setAngularVelocity(Vector3.Zero());
      this.carriedStoneIndex = closest.index;
      this.player.triggerInteract();
      this.audioManager.playUIClick();
      this.showBanner('STONE PICKED UP!', 'Sprint to the glowing center pad and press E to stack!', 1.5);
      this.emitHUD();
    }
  }

  private completeRound(won: boolean): void {
    this.phase = 'finished';
    this.wonRound = won;
    this.score = computeLagoriRoundScore({
      stonesStacked: this.stonesRestacked,
      wonRound: won,
      timeRemainingSec: this.timeRemaining,
      livesRemaining: this.lives,
    });
    this.audioManager.playScoreChime(won);
    this.showBanner(
      won ? 'LAGORI!! TOWER REBUILT!' : 'TAGGED OUT!',
      `Score: ${this.score} pts`,
      3.5
    );

    if (!this.matchReported) {
      this.matchReported = true;
      this.options.onMatchFinished?.({
        score: this.score,
        bestMetricLabel: won ? `7/7 stacked (${Math.round(this.timeRemaining)}s left)` : `${this.stonesRestacked}/7 stones`,
        extraAchievementIds: won ? ['lagori_rebuilder'] : [],
      });
    }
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
    this.restartMode();
  }

  public restartMode(): void {
    this.phase = 'throw';
    this.isCharging = false;
    this.throwPower = 0;
    this.throwsUsed = 0;
    this.carriedStoneIndex = null;
    this.stonesRestacked = 0;
    this.lives = getStartingLivesForRuleSet(this.settings.regionalRuleSet);
    this.timeRemaining = 90;
    this.score = 0;
    this.wonRound = false;
    this.matchReported = false;
    this.aiBallInFlight = false;
    this.aiThrowCooldown = 2.4;
    this.towerAwakened = false;
    this.ballInFlight = false;

    this.player.setPositionAndYaw(new Vector3(0, 0, -8.9), 0);
    this.aiDefender?.setPositionAndYaw(new Vector3(0, 0, 8.5), Math.PI);

    for (const s of this.stones) {
      s.state = 'stacked';
      s.marker.isVisible = false;
    }
    this.syncStackedStones(true);
    this.cameraManager?.snapBehind(this.player.getPosition(), 0);
    this.attachBallToPlayer();
    this.showBanner('LAGORI — 7 STONES', 'Hold & release Left Click to break the stack!', 2.0);
    this.emitHUD();
  }

  private syncStackedStones(kinematicLock: boolean): void {
    let yCursor = 0;
    for (const s of this.stones) {
      if (s.state !== 'stacked') continue;
      const y = yCursor + s.height / 2 + 0.005;
      s.mesh.position.set(0, y, 0);
      s.mesh.rotationQuaternion = null;
      s.mesh.rotation.set(0, 0, 0);
      s.marker.isVisible = false;
      yCursor += s.height + 0.004;

      if (kinematicLock) {
        s.agg.body.setMotionType(PhysicsMotionType.ANIMATED);
        s.agg.body.disablePreStep = true;
        s.agg.body.setLinearVelocity(Vector3.Zero());
        s.agg.body.setAngularVelocity(Vector3.Zero());
      }
    }
  }

  private scatterTowerFromBallHit(impactPos: Vector3, impactSpeed: number): void {
    if (this.phase !== 'throw' || this.towerAwakened) return;

    this.towerAwakened = true;
    this.ballInFlight = false;
    // Realistic velocity-based scatter so all 7 stones fan out 2.5m–8m onto the field (never off-map)
    const baseSpeed = Math.max(2.6, Math.min(5.2, impactSpeed * 0.2));

    this.stones.forEach((s, idx) => {
      if (s.state !== 'stacked') return;
      s.state = 'scattered';
      s.agg.body.setMotionType(PhysicsMotionType.DYNAMIC);
      s.agg.body.disablePreStep = false;

      // Fan the 7 stones cleanly around the pad with a slight bias away from the impact side
      const awayAngle = Math.atan2(-impactPos.x, -impactPos.z);
      const fanAngle = awayAngle + (idx / 7) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const outSpeed = baseSpeed * (0.65 + (idx % 3) * 0.22 + Math.random() * 0.25);
      const upSpeed = 1.6 + Math.random() * 1.4 + idx * 0.12;

      const vel = new Vector3(
        Math.sin(fanAngle) * outSpeed,
        upSpeed,
        Math.cos(fanAngle) * outSpeed
      );
      s.agg.body.setLinearVelocity(vel);
      s.agg.body.setAngularVelocity(
        new Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8)
      );
      s.marker.isVisible = true;
    });

    this.phase = 'rebuild';
    this.stonesRestacked = 0;
    this.parkBallNearDefender();
    this.audioManager.playStoneCrash();
    this.showBanner(
      'TOWER SHATTERED!',
      'Run over glowing stones (or press E / PICK UP) and stack all 7 on the center pad!',
      2.6
    );
    this.emitHUD();
  }

  private checkBallTowerCollision(): void {
    if (!this.ballInFlight || this.phase !== 'throw') return;
    const bPos = this.ballMesh.position;
    const flatDist = Math.hypot(bPos.x, bPos.z);
    const vel = Vector3.Zero();
    this.ballAgg.body.getLinearVelocityToRef(vel);
    const speed = vel.length();

    const nearTower = flatDist < 1.35 && bPos.y < 1.35;
    const hardHit = flatDist < 2.0 && speed > 5.5 && bPos.y < 1.8;
    if (nearTower || hardHit) {
      this.scatterTowerFromBallHit(bPos, speed);
    }
  }

  private tryRecoverMissedThrow(): void {
    if (!this.ballInFlight || this.phase !== 'throw' || this.towerAwakened) return;
    const vel = Vector3.Zero();
    this.ballAgg.body.getLinearVelocityToRef(vel);
    if (vel.length() > 0.45) return;

    this.ballInFlight = false;
    this.attachBallToPlayer();
    this.showBanner('MISSED — TRY AGAIN', 'Step behind the chalk line and charge your throw!', 1.4);
  }

  private parkBallNearDefender(): void {
    const defender = this.aiDefender?.getPosition() ?? new Vector3(0, 0, 8.5);
    this.ballAgg.body.setMotionType(PhysicsMotionType.ANIMATED);
    this.ballAgg.body.disablePreStep = true;
    this.ballAgg.body.setLinearVelocity(Vector3.Zero());
    this.ballAgg.body.setAngularVelocity(Vector3.Zero());
    this.ballMesh.position.set(defender.x + 0.35, 1.05, defender.z);
    this.aiBallInFlight = false;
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
    if (this.tagImmunityTimer > 0) this.tagImmunityTimer -= dt;

    const move = this.inputManager.getMoveVector();
    const camFwd = this.cameraManager.getForwardXZ();
    const camRight = this.cameraManager.getRightXZ();

    const throwBounds =
      this.phase === 'throw'
        ? { ...this.bounds, minZ: -14.5, maxZ: this.throwLineZ }
        : this.bounds;

    this.player.moveLocal(dt, move.x, move.z, move.isRunning, camFwd, camRight, throwBounds);
    const pPos = this.player.getPosition();

    if (this.phase === 'throw') {
      if (this.isCharging) {
        this.throwPower = Math.min(1.0, this.throwPower + dt * 1.1);
        const aimPoint = pPos.add(this.getThrowAimDirection(pPos).scale(7));
        this.player.facePoint(aimPoint);
        this.attachBallToPlayer(true);
      } else if (!this.ballInFlight) {
        this.attachBallToPlayer(false);
      }

      if (!this.towerAwakened) {
        this.syncStackedStones(true);
      }

      if (this.ballInFlight) {
        this.checkBallTowerCollision();
        this.tryRecoverMissedThrow();
      }
    } else if (this.phase === 'rebuild') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.completeRound(false);
      }

      this.stackPadGlow.isVisible = this.carriedStoneIndex !== null;

      // Keep carried stone floating in player's hands
      if (this.carriedStoneIndex !== null) {
        const s = this.stones[this.carriedStoneIndex];
        s.mesh.position.set(pPos.x, pPos.y + 1.18, pPos.z);
        s.marker.isVisible = false;

        // Auto-stack when running directly onto the glowing center pad
        if (Math.hypot(pPos.x, pPos.z) <= 1.65) {
          this.handleInteractStone();
        }
      } else {
        // Auto-pickup when running right over a scattered stone
        for (const s of this.stones) {
          if (s.state !== 'scattered') continue;
          if (Math.hypot(pPos.x - s.mesh.position.x, pPos.z - s.mesh.position.z) <= 1.45) {
            this.handleInteractStone();
            break;
          }
        }
      }

      // Clamp scattered stones to playable field & keep glowing pickup rings visible underneath them
      for (const s of this.stones) {
        if (s.state !== 'scattered') {
          s.marker.isVisible = false;
          continue;
        }
        const pos = s.mesh.position;
        if (Math.abs(pos.x) > 13.5 || Math.abs(pos.z) > 13.5 || pos.y < -0.2) {
          const cx = Math.max(-12, Math.min(12, pos.x));
          const cz = Math.max(-12, Math.min(12, pos.z));
          s.agg.body.disablePreStep = false;
          s.mesh.position.set(cx, s.height / 2 + 0.05, cz);
          s.agg.body.setLinearVelocity(Vector3.Zero());
          s.agg.body.setAngularVelocity(Vector3.Zero());
        }
        s.marker.isVisible = true;
        s.marker.position.set(s.mesh.position.x, 0.05, s.mesh.position.z);
      }

      // AI opposing defender chases & throws the rubber ball to tag the player!
      if (this.aiDefender) {
        this.stepAIDefender(dt, pPos);
      }
    } else {
      this.stackPadGlow.isVisible = false;
      for (const s of this.stones) s.marker.isVisible = false;
    }

    // Smoothly swing camera behind the player's back while running
    if (Math.hypot(move.x, move.z) > 0.12 && !this.isCharging) {
      const followRate = this.phase === 'rebuild' ? 3.2 : 1.4;
      this.cameraManager.followPlayerYaw(dt, this.player.getYaw(), followRate);
    }

    const cameraInterest = this.phase === 'throw' ? this.towerCenter : null;
    const interestWeight = this.phase === 'throw' ? (this.isCharging ? 0.24 : 0.12) : 0;
    this.cameraManager.update(
      dt,
      pPos,
      this.towerCenter,
      this.isCharging,
      cameraInterest,
      interestWeight
    );

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHUD();
    }
  }

  private stepAIDefender(dt: number, playerPos: Vector3): void {
    const ai = this.aiDefender!;
    const aiPos = ai.getPosition();
    const toPlayer = playerPos.subtract(aiPos);
    toPlayer.y = 0;
    const dist = toPlayer.length();

    // Maintain ~7.5m throwing distance while strafing
    if (dist > 8.5) {
      const dir = toPlayer.normalize();
      ai.moveLocal(dt, dir.x, dir.z, false, new Vector3(0, 0, 1), new Vector3(1, 0, 0), this.bounds);
    } else {
      ai.setPositionAndYaw(aiPos, Math.atan2(toPlayer.x, toPlayer.z));
    }

    this.aiThrowCooldown -= dt;
    if (this.aiThrowCooldown <= 0 && dist < 16) {
      this.aiThrowCooldown = 3.2;
      this.aiBallInFlight = true;
      ai.triggerThrow();
      const launch = aiPos.add(new Vector3(0, 1.35, 0));
      const target = playerPos.add(new Vector3(0, 0.9, 0));
      const dir = target.subtract(launch).normalize();
      this.ballAgg.body.setMotionType(PhysicsMotionType.DYNAMIC);
      this.ballAgg.body.disablePreStep = false;
      this.ballMesh.position.copyFrom(launch);
      this.ballAgg.body.setLinearVelocity(dir.scale(15.5));
      this.audioManager.playSwingWhoosh(0.75);
    }

    // Check if the defender's thrown ball tags the player
    if (this.aiBallInFlight && this.tagImmunityTimer <= 0) {
      const bPos = this.ballMesh.position;
      const hitDist = Vector3.Distance(bPos, playerPos.add(new Vector3(0, 0.95, 0)));
      if (hitDist < 0.72) {
        this.aiBallInFlight = false;
        this.tagImmunityTimer = 1.6;
        this.lives -= 1;
        this.audioManager.playGroundBounce(10);
        if (this.lives <= 0) {
          this.completeRound(false);
        } else {
          this.showBanner('TAGGED!', `${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left — keep dodging!`, 1.6);
        }
      }
    }
  }

  private emitHUD(): void {
    if (this.disposed) return;

    const hud: UnifiedHUDState = {
      gameId: 'lagori',
      mode: this.options.mode,
      phaseLabel:
        this.phase === 'throw'
          ? 'Phase 1 · Break the 7-Stone Tower'
          : this.phase === 'rebuild'
          ? 'Phase 2 · Rebuild & Dodge!'
          : this.wonRound
          ? 'LAGORI! Round Won'
          : 'Round Over',
      score: this.score,
      attemptLabel: `${this.stonesRestacked} / 7 Stones`,
      primaryMetricLabel: 'Lives',
      primaryMetricValue: '❤'.repeat(Math.max(0, this.lives)) || '0',
      secondaryMetricLabel: 'Carrying',
      secondaryMetricValue: this.carriedStoneIndex !== null ? '1 Stone' : 'Empty',
      timerSeconds: this.phase === 'rebuild' ? Math.ceil(this.timeRemaining) : null,
      powerRatio: this.throwPower,
      powerLabel: 'Throw Power',
      isCharging: this.isCharging,
      liveBanner: this.bannerTitle,
      bannerSubtext: this.bannerSubtext,
      contextualHint:
        this.phase === 'throw'
          ? 'WASD to line up · RMB drag to look · Hold & release LMB (or THROW) at the tower!'
          : this.carriedStoneIndex !== null
          ? 'Sprint to the glowing center pad — E / STACK to place the stone!'
          : 'Run to a scattered stone — E / PICK UP · SHIFT to sprint · SPACE to jump-dodge!',
      fps: this.sceneManager.getFps(),
      isMatchComplete: this.phase === 'finished',
      matchSummaryTitle: this.wonRound ? 'LAGORI!! Victory!' : 'Tagged Out!',
      matchSummaryRows: [
        { label: 'Stones Restacked', value: `${this.stonesRestacked} / 7`, highlight: this.wonRound },
        { label: 'Time Remaining', value: `${Math.ceil(this.timeRemaining)}s` },
        { label: 'Final Score', value: `${this.score} pts`, highlight: true },
      ],
      xpEarned: Math.max(25, Math.round(this.score * 0.15) + 25),
      multiplayer: null,
    };

    this.options.onHUDUpdate(hud);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.inputManager?.dispose();
    this.player?.dispose();
    this.aiDefender?.dispose();
    this.cameraManager?.dispose();
    this.physicsManager?.dispose();
    this.audioManager?.dispose();
    this.sceneManager?.dispose();
  }
}
