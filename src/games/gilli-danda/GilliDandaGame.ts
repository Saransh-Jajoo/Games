import { Color3, Quaternion, Vector3 } from '@babylonjs/core';
import { SceneManager } from '../../engine/SceneManager';
import { PhysicsManager } from '../../engine/PhysicsManager';
import { InputManager } from '../../engine/InputManager';
import { CameraManager } from '../../engine/CameraManager';
import { AudioManager } from '../../engine/AudioManager';
import { GameMode, GameSettings, IGameInstance } from '../../platform/types';
import { GILLI_DANDA_PHYSICS_CONFIG } from './config/physicsConfig';
import {
  buildVillagePlaygroundScene,
  PlaygroundEnvironment,
} from './scenes/VillagePlaygroundScene';
import { PlayerCharacter } from './entities/PlayerCharacter';
import { GilliEntity } from './entities/GilliEntity';
import { GilliPhysicsController } from './physics/GilliPhysicsController';
import {
  GameLoopController,
  GilliDandaHUDState,
  MultiplayerHUDInfo,
} from './gameplay/GameLoopController';
import {
  computeHorizontalDistance,
  ShotAccuracyRating,
} from './gameplay/ScoringSystem';
import { MultiplayerClient } from '../../multiplayer/MultiplayerClient';
import { ServerRoomSnapshot } from '../../multiplayer/types';

export interface GilliDandaGameOptions {
  canvas: HTMLCanvasElement;
  mode: GameMode;
  settings: GameSettings;
  onHUDUpdate: (hud: GilliDandaHUDState) => void;
  onPauseRequested: () => void;
  multiplayerClient?: MultiplayerClient | null;
}

export class GilliDandaGame implements IGameInstance {
  private readonly options: GilliDandaGameOptions;
  private readonly config = GILLI_DANDA_PHYSICS_CONFIG;

  private sceneManager!: SceneManager;
  private physicsManager!: PhysicsManager;
  private inputManager!: InputManager;
  private cameraManager!: CameraManager;
  private audioManager!: AudioManager;
  private environment!: PlaygroundEnvironment;

  private player!: PlayerCharacter;
  private remotePlayer: PlayerCharacter | null = null;
  private gilli!: GilliEntity;
  private gilliPhysics!: GilliPhysicsController;
  private loop!: GameLoopController;

  private settings: GameSettings;
  private isCharging = false;
  private swingPower = 0;
  private swingHitConsumed = false;
  private lastShotPower = 0;
  private lastShotRating: ShotAccuracyRating = 'miss';
  private lastShotAccuracyPercent = 0;
  private originPos = new Vector3(
    GILLI_DANDA_PHYSICS_CONFIG.gilliSpawn.x,
    GILLI_DANDA_PHYSICS_CONFIG.gilliSpawn.y,
    GILLI_DANDA_PHYSICS_CONFIG.gilliSpawn.z
  );

  private hudEmitAccum = 0;
  private netSyncAccum = 0;
  private ringPulseTime = 0;
  private mpClient: MultiplayerClient | null = null;
  private mpSnapshot: ServerRoomSnapshot | null = null;
  private mpUnsubscribe: (() => void) | null = null;
  private disposed = false;

  constructor(options: GilliDandaGameOptions) {
    this.options = options;
    this.settings = { ...options.settings };
    this.mpClient = options.multiplayerClient ?? null;
  }

  public async init(): Promise<void> {
    this.sceneManager = new SceneManager(
      this.options.canvas,
      this.settings.shadowQuality
    );
    this.physicsManager = new PhysicsManager(this.sceneManager.scene);
    await this.physicsManager.init(this.config.gravity, this.config.fixedTimestep);

    this.audioManager = new AudioManager();
    this.audioManager.setSettings(
      this.settings.soundEnabled,
      this.settings.soundVolume
    );

    this.environment = buildVillagePlaygroundScene(
      this.sceneManager.scene,
      this.physicsManager,
      this.settings.shadowQuality
    );

    this.cameraManager = new CameraManager(this.sceneManager.scene);
    this.cameraManager.setColliderMeshes(this.environment.cameraColliders);
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);

    // Local player character (warm saffron kurta)
    this.player = new PlayerCharacter(
      this.sceneManager.scene,
      'localPlayer',
      {
        kurtaColor: new Color3(0.95, 0.44, 0.12),
        accentColor: new Color3(0.98, 0.8, 0.18),
      },
      this.environment.shadowGenerator
    );

    // Physical Havok Gilli
    this.gilli = new GilliEntity(this.sceneManager.scene, this.physicsManager);
    if (this.environment.shadowGenerator) {
      this.environment.shadowGenerator.addShadowCaster(this.gilli.mesh, true);
    }

    this.gilliPhysics = new GilliPhysicsController();
    this.loop = new GameLoopController(this.options.mode);

    this.inputManager = new InputManager(this.options.canvas, {
      onLift: () => this.handleLiftInput(),
      onInteract: () => this.handleInteractInput(),
      onReset: () => this.resetAttempt(),
      onPause: () => this.options.onPauseRequested(),
      onSwingChargeStart: () => this.handleSwingChargeStart(),
      onSwingRelease: () => this.handleSwingRelease(),
      onCameraDelta: (dx, dy) => this.cameraManager.rotateBy(dx, dy),
      onCameraZoom: (delta) => this.cameraManager.zoomBy(delta),
    });

    // If multiplayer, subscribe to authoritative server state
    if (this.options.mode === 'multiplayer' && this.mpClient) {
      this.gilli.setDynamic(false);
      this.mpUnsubscribe = this.mpClient.onSnapshot((snap) => {
        this.handleMultiplayerSnapshot(snap);
      });
      const currentSnap = this.mpClient.getLatestSnapshot();
      if (currentSnap) {
        this.handleMultiplayerSnapshot(currentSnap);
      }
    }

    this.positionPlayerForAttempt();
    this.sceneManager.onFrame((dt) => this.update(dt));
    this.emitHUD(true);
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
    const qualityChanged = settings.shadowQuality !== this.settings.shadowQuality;
    this.settings = { ...settings };
    this.audioManager?.setSettings(settings.soundEnabled, settings.soundVolume);
    this.cameraManager?.setSensitivity(settings.cameraSensitivity);
    if (qualityChanged && this.sceneManager && this.environment) {
      this.sceneManager.applyQualityScaling(settings.shadowQuality);
      this.environment.updateShadowQuality(settings.shadowQuality);
      this.player?.addShadowCasters(this.environment.shadowGenerator);
      this.remotePlayer?.addShadowCasters(this.environment.shadowGenerator);
      if (this.gilli && this.environment.shadowGenerator) {
        this.environment.shadowGenerator.addShadowCaster(this.gilli.mesh, true);
      }
    }
  }

  public resetAttempt(): void {
    if (this.options.mode === 'multiplayer') {
      if (this.mpClient && this.isMyMultiplayerTurn()) {
        this.mpClient.sendResetTurn();
      }
      return;
    }

    if (this.loop.phase === 'challenge_complete') {
      this.restartMode();
      return;
    }

    this.isCharging = false;
    this.swingPower = 0;
    this.swingHitConsumed = false;
    this.player.animator.setChargeRatio(0);
    this.gilli.resetTo(this.originPos);
    this.gilliPhysics.resetTracking();
    this.cameraManager.setMode('follow');
    this.loop.resetAttempt();
    this.positionPlayerForAttempt();
    this.emitHUD(true);
  }

  public restartMode(): void {
    if (this.options.mode === 'multiplayer') {
      this.mpClient?.sendRestartMatch();
      return;
    }
    this.loop.restartAll();
    this.resetAttempt();
  }

  private positionPlayerForAttempt(): void {
    const spawn = new Vector3(
      this.config.playerSpawn.x,
      0,
      this.config.playerSpawn.z
    );
    this.player.setPositionAndYaw(spawn, Math.atan2(-spawn.x, -spawn.z));
    this.cameraManager.alignBehindYaw(0);
  }

  private isMyMultiplayerTurn(): boolean {
    if (this.options.mode !== 'multiplayer') return true;
    if (!this.mpSnapshot || !this.mpClient) return false;
    return (
      this.mpSnapshot.matchStatus === 'playing' &&
      this.mpSnapshot.activeTurnSessionId === this.mpClient.sessionId
    );
  }

  private handleInteractInput(): void {
    if (!this.isMyMultiplayerTurn()) return;
    if (this.loop.phase === 'positioning' || this.loop.phase === 'ready_to_lift') {
      // Snap player into ideal striking stance beside the gilli facing downrange (+Z)
      const gPos = this.gilli.getPosition();
      const stancePos = new Vector3(gPos.x - 0.88, 0, gPos.z - 0.45);
      this.player.setPositionAndYaw(stancePos, 0.25);
      this.cameraManager.alignBehindYaw(0);
      this.loop.updateProximity(true);
      this.loop.showBanner('STANCE READY', 'Press SPACE to flip the Gilli!', 1.2);
      this.emitHUD(true);
    }
  }

  private handleLiftInput(): void {
    if (!this.isMyMultiplayerTurn()) return;

    const gilliDist = Vector3.Distance(
      new Vector3(this.player.getPosition().x, 0, this.player.getPosition().z),
      new Vector3(this.gilli.getPosition().x, 0, this.gilli.getPosition().z)
    );

    if (
      (this.loop.phase === 'ready_to_lift' || this.loop.phase === 'positioning') &&
      gilliDist <= this.config.interactRange
    ) {
      this.player.facePoint(this.gilli.getPosition());
      this.player.animator.triggerLift();
      this.audioManager.playTipLift();

      const forward = this.cameraManager.getForwardXZ();
      if (this.options.mode === 'multiplayer' && this.mpClient) {
        this.mpClient.sendLift(forward.x, forward.z);
        this.loop.onLiftStarted();
      } else {
        this.gilliPhysics.resetTracking();
        this.gilli.applyTipLiftImpulse(forward);
        this.loop.onLiftStarted();
      }
      this.emitHUD(true);
    }
  }

  private handleSwingChargeStart(): void {
    if (!this.isMyMultiplayerTurn()) return;
    if (
      this.loop.phase === 'airborne_lift' ||
      this.loop.phase === 'ready_to_lift' ||
      this.loop.phase === 'positioning'
    ) {
      this.isCharging = true;
      this.swingPower = this.config.minSwingPower;
      this.cameraManager.setMode('swing');
    }
  }

  private handleSwingRelease(): void {
    if (!this.isCharging) return;
    this.isCharging = false;
    const powerToUse = Math.max(
      this.config.minSwingPower,
      Math.min(this.config.maxSwingPower, this.swingPower)
    );
    this.player.animator.setChargeRatio(0);
    this.player.animator.triggerSwing();
    this.audioManager.playSwingWhoosh(powerToUse);
    this.lastShotPower = powerToUse;
    this.swingHitConsumed = false;

    if (this.loop.phase !== 'in_flight') {
      this.cameraManager.setMode('follow');
    }

    // In multiplayer, immediately send strike attempt with our aim direction & power when airborne
    if (
      this.options.mode === 'multiplayer' &&
      this.mpClient &&
      this.loop.phase === 'airborne_lift'
    ) {
      const aim = this.cameraManager.getForwardXZ();
      const pPos = this.player.getPosition();
      this.mpClient.sendStrike(aim.x, aim.z, powerToUse, pPos.x, pPos.z);
      this.swingHitConsumed = true;
    }

    this.swingPower = 0;
    this.emitHUD(true);
  }

  private update(dt: number): void {
    if (this.disposed) return;

    // 1. Update local character movement
    const move = this.inputManager.getMoveVector();
    const camFwd = this.cameraManager.getForwardXZ();
    const camRight = this.cameraManager.getRightXZ();

    this.player.moveLocal(dt, move.x, move.z, move.isRunning, camFwd, camRight);

    // 2. Update remote player interpolation (multiplayer)
    if (this.remotePlayer) {
      this.remotePlayer.updateRemote(dt);
    }

    // 3. Charge swing meter if holding LMB
    if (this.isCharging) {
      this.swingPower = Math.min(
        this.config.maxSwingPower,
        this.swingPower + this.config.swingChargeRate * dt
      );
      this.player.animator.setChargeRatio(this.swingPower);
      // Face camera aim direction while charging for natural aiming
      const aimPoint = this.player.getPosition().add(camFwd.scale(4));
      this.player.facePoint(aimPoint);
    }

    // 4. Proximity & glowing interaction ring animation
    const gPos = this.gilli.getPosition();
    const pPos = this.player.getPosition();
    const flatDistToGilli = Math.hypot(pPos.x - gPos.x, pPos.z - gPos.z);
    const withinRange = flatDistToGilli <= this.config.interactRange;

    this.ringPulseTime += dt;
    const showRing =
      (this.loop.phase === 'positioning' || this.loop.phase === 'ready_to_lift') &&
      this.isMyMultiplayerTurn();
    this.environment.interactRing.isVisible = showRing;
    if (showRing) {
      this.environment.interactRing.position.set(gPos.x, 0.06, gPos.z);
      const pulse = 1 + Math.sin(this.ringPulseTime * 4.5) * (withinRange ? 0.14 : 0.05);
      this.environment.interactRing.scaling.set(pulse, 1, pulse);
    }

    // 5. Single-player local Havok physics state machine
    if (this.options.mode !== 'multiplayer') {
      this.stepSinglePlayerPhysics(dt, withinRange, camFwd);
    } else {
      this.stepMultiplayerSync(dt, withinRange);
    }

    // 6. Camera update (follow / swing / shot-follow)
    this.cameraManager.update(dt, pPos, gPos, this.isCharging);

    // 7. Throttled HUD updates (~20 Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHUD(false);
    }
  }

  private stepSinglePlayerPhysics(
    dt: number,
    withinRange: boolean,
    camFwd: Vector3
  ): void {
    this.loop.updateProximity(withinRange);

    // Check real danda-to-gilli midair collision during active swing window
    if (
      this.loop.phase === 'airborne_lift' &&
      this.player.animator.isSwinging() &&
      !this.swingHitConsumed
    ) {
      const progress = this.player.animator.getSwingProgress();
      if (progress >= 0.08 && progress <= 0.82) {
        const contact = this.gilliPhysics.checkMidairContact(
          this.player.danda,
          this.gilli,
          camFwd,
          this.player.getPosition()
        );
        if (contact.hit) {
          this.swingHitConsumed = true;
          this.lastShotRating = contact.rating;
          this.lastShotAccuracyPercent = contact.accuracyPercent;
          this.gilli.applyMidairStrikeImpulse(
            contact.launchDirection,
            this.lastShotPower,
            contact.contactPoint,
            contact.qualityMultiplier
          );
          this.audioManager.playMidairStrike(this.lastShotPower);
          this.cameraManager.setMode('shot-follow');
          this.loop.onMidairHit(contact.rating);
          this.emitHUD(true);
        }
      }
    }

    // Monitor airborne lift (if player fails to hit before gilli drops back to ground)
    if (this.loop.phase === 'airborne_lift') {
      const mon = this.gilliPhysics.stepFlightMonitoring(dt, this.gilli);
      if (mon.bounced) {
        this.audioManager.playGroundBounce(mon.bounceSpeed);
      }
      if (mon.hitGroundBeforeStrike) {
        this.audioManager.playGroundBounce(4);
        this.gilli.setTrailActive(false);
        this.loop.onShotSettled({
          distanceMeters: 0,
          accuracyRating: 'miss',
          accuracyPercent: 0,
          powerUsed: this.lastShotPower,
          inCorridor: false,
        });
        this.emitHUD(true);
      }
    } else if (this.loop.phase === 'in_flight') {
      const mon = this.gilliPhysics.stepFlightMonitoring(dt, this.gilli);
      if (mon.bounced) {
        this.audioManager.playGroundBounce(mon.bounceSpeed);
      }
      if (mon.settled) {
        this.gilli.setTrailActive(false);
        const landing = this.gilli.getPosition();
        const dist = computeHorizontalDistance(this.originPos, landing);
        const inCorridor = Math.abs(landing.x) <= 14 && landing.z >= 0;
        const prevBest = this.loop.tracker.getSummary().bestDistance;
        const rec = this.loop.onShotSettled({
          distanceMeters: dist,
          accuracyRating: this.lastShotRating,
          accuracyPercent: this.lastShotAccuracyPercent,
          powerUsed: this.lastShotPower,
          inCorridor,
        });
        this.audioManager.playScoreChime(rec.distanceMeters > prevBest);
        this.cameraManager.setMode('follow');
        this.emitHUD(true);
      }
    }

    const { shouldAutoReset } = this.loop.tickTimers(dt);
    if (shouldAutoReset) {
      this.resetAttempt();
    }
  }

  private stepMultiplayerSync(dt: number, withinRange: boolean): void {
    this.loop.tickTimers(dt);
    if (this.isMyMultiplayerTurn()) {
      this.loop.updateProximity(withinRange);
    }

    // Send local player position/yaw/animState to server at ~20 Hz
    this.netSyncAccum += dt;
    if (this.mpClient && this.netSyncAccum >= 0.05) {
      this.netSyncAccum = 0;
      const pos = this.player.getPosition();
      this.mpClient.sendPlayerMove(
        pos.x,
        pos.y,
        pos.z,
        this.player.getYaw(),
        this.player.getAnimState()
      );
    }
  }

  private handleMultiplayerSnapshot(snap: ServerRoomSnapshot): void {
    if (this.disposed) return;
    const prevPhase = this.mpSnapshot?.gilliPhase;
    this.mpSnapshot = snap;

    // Authoritative gilli transform from server
    const gPos = new Vector3(snap.gilliX, snap.gilliY, snap.gilliZ);
    const gRot = new Quaternion(snap.gilliQx, snap.gilliQy, snap.gilliQz, snap.gilliQw);
    this.gilli.setAuthoritativeTransform(gPos, gRot);
    this.gilli.setTrailActive(snap.gilliPhase === 'in_flight' || snap.gilliPhase === 'airborne_lift');

    // Sync phase & camera mode
    if (snap.gilliPhase === 'in_flight') {
      this.loop.setPhase('in_flight');
      this.cameraManager.setMode('shot-follow');
      if (prevPhase !== 'in_flight') {
        this.audioManager.playMidairStrike(0.85);
        this.loop.showBanner('STRUCK!', 'Tracking authoritative shot distance...', 1.3);
      }
    } else if (snap.gilliPhase === 'airborne_lift') {
      this.loop.setPhase('airborne_lift');
      if (prevPhase !== 'airborne_lift') {
        this.audioManager.playTipLift();
      }
    } else if (snap.gilliPhase === 'scored') {
      this.loop.setPhase('scored');
      this.cameraManager.setMode('follow');
      if (prevPhase !== 'scored') {
        this.audioManager.playScoreChime(false);
        this.loop.showBanner(
          `${snap.lastShotDistance.toFixed(1)}m`,
          snap.lastShotRating === 'miss'
            ? 'Missed midair — switching turn!'
            : `+${snap.lastShotPoints} pts (${snap.lastShotRating.toUpperCase()})`,
          2.2
        );
      }
    } else {
      this.loop.setPhase('positioning');
      this.cameraManager.setMode('follow');
    }

    // Spawn or update remote opponent character
    const myId = this.mpClient?.sessionId;
    const opponent = snap.players.find((p) => p.sessionId !== myId);
    if (opponent) {
      if (!this.remotePlayer) {
        this.remotePlayer = new PlayerCharacter(
          this.sceneManager.scene,
          'remotePlayer',
          {
            kurtaColor: new Color3(0.11, 0.58, 0.62), // peacock teal kurta for Player 2
            accentColor: new Color3(0.98, 0.82, 0.2),
            label: opponent.name,
          },
          this.environment.shadowGenerator
        );
      }
      this.remotePlayer.setRemoteState(
        opponent.x,
        opponent.y,
        opponent.z,
        opponent.yaw,
        opponent.animState
      );
    }

    this.emitHUD(true);
  }

  private buildMultiplayerHUDInfo(): MultiplayerHUDInfo | null {
    if (this.options.mode !== 'multiplayer' || !this.mpSnapshot || !this.mpClient) {
      return null;
    }
    const myId = this.mpClient.sessionId;
    const me = this.mpSnapshot.players.find((p) => p.sessionId === myId);
    const opp = this.mpSnapshot.players.find((p) => p.sessionId !== myId);

    return {
      roomCode: this.mpSnapshot.roomCode,
      myPlayerId: myId,
      myName: me?.name ?? 'You',
      opponentName: opp?.name ?? 'Waiting...',
      isMyTurn:
        this.mpSnapshot.matchStatus === 'playing' &&
        this.mpSnapshot.activeTurnSessionId === myId,
      myScore: me?.score ?? 0,
      opponentScore: opp?.score ?? 0,
      myBestDistance: me?.bestDistance ?? 0,
      opponentBestDistance: opp?.bestDistance ?? 0,
      currentRound: this.mpSnapshot.currentRound,
      totalRounds: this.mpSnapshot.totalRounds,
      matchStatus: this.mpSnapshot.matchStatus,
      winnerName: this.mpSnapshot.winnerName,
      opponentDisconnected: this.mpSnapshot.opponentDisconnected,
    };
  }

  private emitHUD(force: boolean): void {
    if (this.disposed) return;
    const gPos = this.gilli.getPosition();
    const pPos = this.player.getPosition();
    const withinRange = Math.hypot(pPos.x - gPos.x, pPos.z - gPos.z) <= this.config.interactRange;
    const liveDist =
      this.loop.phase === 'in_flight' || this.loop.phase === 'scored'
        ? computeHorizontalDistance(this.originPos, gPos)
        : 0;

    const hud = this.loop.buildHUDState({
      withinInteractRange: withinRange,
      swingPower: this.swingPower,
      isCharging: this.isCharging,
      liveDistance: liveDist,
      fps: this.sceneManager.getFps(),
      multiplayer: this.buildMultiplayerHUDInfo(),
    });

    if (force || true) {
      this.options.onHUDUpdate(hud);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mpUnsubscribe?.();
    this.inputManager?.dispose();
    this.player?.dispose();
    this.remotePlayer?.dispose();
    this.gilli?.dispose();
    this.environment?.dispose();
    this.cameraManager?.dispose();
    this.physicsManager?.dispose();
    this.audioManager?.dispose();
    this.sceneManager?.dispose();
  }
}
