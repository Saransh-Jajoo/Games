import { Color3, Quaternion, Vector3 } from '@babylonjs/core';
import { SceneManager } from '../../engine/SceneManager';
import { PhysicsManager } from '../../engine/PhysicsManager';
import { InputManager } from '../../engine/InputManager';
import { CameraManager } from '../../engine/CameraManager';
import { AudioManager } from '../../engine/AudioManager';
import {
  CharacterCustomization,
  GameMode,
  GameSettings,
  IGameInstance,
  UnifiedHUDState,
} from '../../platform/types';
import { GILLI_DANDA_PHYSICS_CONFIG } from './config/physicsConfig';
import {
  buildVillagePlaygroundScene,
  PlaygroundEnvironment,
} from './scenes/VillagePlaygroundScene';
import { PlayerCharacter } from './entities/PlayerCharacter';
import { GilliEntity } from './entities/GilliEntity';
import { GilliPhysicsController } from './physics/GilliPhysicsController';
import { GameLoopController, GameplayPhase } from './gameplay/GameLoopController';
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

const PHASE_LABELS: Record<GameplayPhase, string> = {
  positioning: 'Phase 1 · Approach Gilli',
  ready_to_lift: 'Phase 2 · Strike Tip (SPACE)',
  airborne_lift: 'Phase 3 · Midair Strike!',
  in_flight: 'Phase 4 · Measuring Shot',
  scored: 'Shot Recorded',
  challenge_complete: 'Challenge Complete',
};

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
  private matchReported = false;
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
      this.settings.soundVolume,
      this.settings.ambienceEnabled
    );

    this.environment = buildVillagePlaygroundScene(
      this.sceneManager.scene,
      this.physicsManager,
      this.settings.shadowQuality
    );

    this.cameraManager = new CameraManager(this.sceneManager.scene);
    this.cameraManager.applyGameProfile('gilli-danda');
    this.cameraManager.setColliderMeshes(this.environment.cameraColliders);
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);

    this.player = new PlayerCharacter(
      this.sceneManager.scene,
      'localPlayer',
      {
        kurtaColor: Color3.FromHexString(this.options.customization.kurtaColor),
        accentColor: Color3.FromHexString(this.options.customization.accentColor),
      },
      this.environment.shadowGenerator
    );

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
    const qualityChanged = settings.shadowQuality !== this.settings.shadowQuality;
    this.settings = { ...settings };
    this.audioManager?.setSettings(
      settings.soundEnabled,
      settings.soundVolume,
      settings.ambienceEnabled
    );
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
    this.emitHUD();
  }

  public restartMode(): void {
    if (this.options.mode === 'multiplayer') {
      this.mpClient?.sendRestartMatch();
      return;
    }
    this.matchReported = false;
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
    this.cameraManager.snapBehind(spawn, 0);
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
      const gPos = this.gilli.getPosition();
      const stancePos = new Vector3(gPos.x - 0.88, 0, gPos.z - 0.45);
      this.player.setPositionAndYaw(stancePos, 0.25);
      this.cameraManager.alignBehindYaw(0);
      this.loop.updateProximity(true);
      this.loop.showBanner('STANCE READY', 'Press SPACE to flip the Gilli!', 1.2);
      this.emitHUD();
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
      this.emitHUD();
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
    this.emitHUD();
  }

  private update(dt: number): void {
    if (this.disposed) return;

    const move = this.inputManager.getMoveVector();
    const camFwd = this.cameraManager.getForwardXZ();
    const camRight = this.cameraManager.getRightXZ();

    this.player.moveLocal(dt, move.x, move.z, move.isRunning, camFwd, camRight);

    if (
      Math.hypot(move.x, move.z) > 0.12 &&
      !this.isCharging &&
      this.cameraManager.getMode() === 'follow'
    ) {
      this.cameraManager.followPlayerYaw(dt, this.player.getYaw(), 2.2);
    }

    if (this.remotePlayer) {
      this.remotePlayer.updateRemote(dt);
    }

    if (this.isCharging) {
      this.swingPower = Math.min(
        this.config.maxSwingPower,
        this.swingPower + this.config.swingChargeRate * dt
      );
      this.player.animator.setChargeRatio(this.swingPower);
      const aimPoint = this.player.getPosition().add(camFwd.scale(4));
      this.player.facePoint(aimPoint);
    }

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

    if (this.options.mode !== 'multiplayer') {
      this.stepSinglePlayerPhysics(dt, withinRange, camFwd);
    } else {
      this.stepMultiplayerSync(dt, withinRange);
    }

    this.cameraManager.update(dt, pPos, gPos, this.isCharging);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHUD();
    }
  }

  private stepSinglePlayerPhysics(
    dt: number,
    withinRange: boolean,
    camFwd: Vector3
  ): void {
    this.loop.updateProximity(withinRange);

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
          this.emitHUD();
        }
      }
    }

    if (this.loop.phase === 'airborne_lift') {
      const mon = this.gilliPhysics.stepFlightMonitoring(dt, this.gilli);
      if (mon.bounced) this.audioManager.playGroundBounce(mon.bounceSpeed);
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
        this.checkReportChallengeDone();
        this.emitHUD();
      }
    } else if (this.loop.phase === 'in_flight') {
      const mon = this.gilliPhysics.stepFlightMonitoring(dt, this.gilli);
      if (mon.bounced) this.audioManager.playGroundBounce(mon.bounceSpeed);
      if (mon.settled) {
        this.gilli.setTrailActive(false);
        const landing = this.gilli.getPosition();
        const dist = computeHorizontalDistance(this.originPos, landing);
        const inCorridor = Math.abs(landing.x) <= 14 && landing.z >= 0;
        const effectiveDist =
          this.settings.regionalRuleSet === 'danda-lengths' && !inCorridor
            ? 0
            : dist;
        const prevBest = this.loop.tracker.getSummary().bestDistance;
        const rec = this.loop.onShotSettled({
          distanceMeters: effectiveDist,
          accuracyRating: effectiveDist === 0 ? 'miss' : this.lastShotRating,
          accuracyPercent: this.lastShotAccuracyPercent,
          powerUsed: this.lastShotPower,
          inCorridor,
        });
        this.audioManager.playScoreChime(rec.distanceMeters > prevBest);
        this.cameraManager.setMode('follow');
        this.checkReportChallengeDone();
        this.emitHUD();
      }
    }

    const { shouldAutoReset } = this.loop.tickTimers(dt);
    if (shouldAutoReset) {
      this.resetAttempt();
    }
  }

  private checkReportChallengeDone(): void {
    const summary = this.loop.tracker.getSummary();
    if (summary.isComplete && !this.matchReported) {
      this.matchReported = true;
      const extras: string[] = [];
      if (summary.bestDistance >= 40) extras.push('gilli_40m');
      this.options.onMatchFinished?.({
        score: summary.totalScore,
        bestMetricLabel: `${summary.bestDistance.toFixed(1)}m best`,
        extraAchievementIds: extras,
      });
    }
  }

  private stepMultiplayerSync(dt: number, withinRange: boolean): void {
    this.loop.tickTimers(dt);
    if (this.isMyMultiplayerTurn()) {
      this.loop.updateProximity(withinRange);
    }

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

    const gPos = new Vector3(snap.gilliX, snap.gilliY, snap.gilliZ);
    const gRot = new Quaternion(snap.gilliQx, snap.gilliQy, snap.gilliQz, snap.gilliQw);
    this.gilli.setAuthoritativeTransform(gPos, gRot);
    this.gilli.setTrailActive(
      snap.gilliPhase === 'in_flight' || snap.gilliPhase === 'airborne_lift'
    );

    if (snap.gilliPhase === 'in_flight') {
      this.loop.setPhase('in_flight');
      this.cameraManager.setMode('shot-follow');
      if (prevPhase !== 'in_flight') {
        this.audioManager.playMidairStrike(0.85);
        this.loop.showBanner('STRUCK!', 'Tracking authoritative shot distance...', 1.3);
      }
    } else if (snap.gilliPhase === 'airborne_lift') {
      this.loop.setPhase('airborne_lift');
      if (prevPhase !== 'airborne_lift') this.audioManager.playTipLift();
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

    const myId = this.mpClient?.sessionId;
    const opponent = snap.players.find((p) => p.sessionId !== myId);
    if (opponent) {
      if (!this.remotePlayer) {
        this.remotePlayer = new PlayerCharacter(
          this.sceneManager.scene,
          'remotePlayer',
          {
            kurtaColor: new Color3(0.11, 0.58, 0.62),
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

    if (snap.matchStatus === 'finished' && !this.matchReported) {
      this.matchReported = true;
      const me = snap.players.find((p) => p.sessionId === myId);
      this.options.onMatchFinished?.({
        score: me?.score ?? 0,
        bestMetricLabel: `${(me?.bestDistance ?? 0).toFixed(1)}m best`,
        extraAchievementIds: (me?.bestDistance ?? 0) >= 40 ? ['gilli_40m'] : [],
      });
    }

    this.emitHUD();
  }

  private emitHUD(): void {
    if (this.disposed) return;
    const gPos = this.gilli.getPosition();
    const summary = this.loop.tracker.getSummary();
    const liveDist =
      this.loop.phase === 'in_flight' || this.loop.phase === 'scored'
        ? computeHorizontalDistance(this.originPos, gPos)
        : 0;

    const myId = this.mpClient?.sessionId ?? '';
    const me = this.mpSnapshot?.players.find((p) => p.sessionId === myId);
    const opp = this.mpSnapshot?.players.find((p) => p.sessionId !== myId);

    const isDandaRule = this.settings.regionalRuleSet === 'danda-lengths';
    const bestLabel = isDandaRule
      ? `${(summary.bestDistance / this.config.dandaLength).toFixed(1)} dandas`
      : `${summary.bestDistance.toFixed(1)} m`;

    const isComplete =
      this.loop.phase === 'challenge_complete' ||
      this.mpSnapshot?.matchStatus === 'finished';

    const mp =
      this.options.mode === 'multiplayer' && this.mpSnapshot
        ? {
            roomCode: this.mpSnapshot.roomCode,
            myPlayerId: myId,
            myName: me?.name ?? this.options.customization.playerName,
            opponentName: opp?.name ?? 'Waiting...',
            isMyTurn:
              this.mpSnapshot.matchStatus === 'playing' &&
              this.mpSnapshot.activeTurnSessionId === myId,
            myScore: me?.score ?? 0,
            opponentScore: opp?.score ?? 0,
            myBestMetric: me?.bestDistance ?? 0,
            opponentBestMetric: opp?.bestDistance ?? 0,
            metricUnit: 'm',
            currentRound: this.mpSnapshot.currentRound,
            totalRounds: this.mpSnapshot.totalRounds,
            matchStatus: this.mpSnapshot.matchStatus,
            winnerName: this.mpSnapshot.winnerName,
            opponentDisconnected: this.mpSnapshot.opponentDisconnected,
          }
        : null;

    const unified: UnifiedHUDState = {
      gameId: 'gilli-danda',
      mode: this.options.mode,
      phaseLabel: PHASE_LABELS[this.loop.phase],
      score: mp ? mp.myScore : summary.totalScore,
      attemptLabel:
        summary.maxAttempts !== null
          ? `${Math.min(summary.attempts + 1, summary.maxAttempts)} / ${summary.maxAttempts}`
          : `#${summary.attempts + 1}`,
      primaryMetricLabel: isDandaRule ? 'Best (Dandas)' : 'Best Shot',
      primaryMetricValue: liveDist > 0 && this.loop.phase === 'in_flight' ? `${liveDist.toFixed(1)} m` : bestLabel,
      secondaryMetricLabel: 'Accuracy',
      secondaryMetricValue: `${summary.averageAccuracy}%`,
      timerSeconds: null,
      powerRatio: this.swingPower,
      powerLabel: 'Swing Power',
      isCharging: this.isCharging,
      liveBanner: this.loop.buildHUDState({
        withinInteractRange: true,
        swingPower: this.swingPower,
        isCharging: this.isCharging,
        liveDistance: liveDist,
        fps: 60,
        multiplayer: null,
      }).bannerText,
      bannerSubtext: this.loop.buildHUDState({
        withinInteractRange: true,
        swingPower: this.swingPower,
        isCharging: this.isCharging,
        liveDistance: liveDist,
        fps: 60,
        multiplayer: null,
      }).bannerSubtext,
      contextualHint: this.loop.getContextualHint(mp ? mp.isMyTurn : true),
      fps: this.sceneManager.getFps(),
      isMatchComplete: isComplete,
      matchSummaryTitle: mp ? 'Gilli Danda Match Complete!' : '5-Shot Challenge Complete!',
      matchSummaryRows: summary.shots.map((s) => ({
        label: `Shot #${s.attemptNumber} · ${s.distanceMeters.toFixed(1)}m (${s.accuracyRating.toUpperCase()})`,
        value: `+${s.points} pts`,
        highlight: s.accuracyRating === 'perfect',
      })),
      xpEarned: Math.max(25, Math.round(summary.totalScore * 0.15) + 25),
      multiplayer: mp,
    };

    this.options.onHUDUpdate(unified);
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
