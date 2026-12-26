import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  LinesMesh,
  Mesh,
  MeshBuilder,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { SceneManager } from '../../engine/SceneManager';
import { InputManager } from '../../engine/InputManager';
import { CameraManager } from '../../engine/CameraManager';
import { AudioManager } from '../../engine/AudioManager';
import { CharacterModel } from '../../engine/CharacterModel';
import {
  createAtmosphericSky,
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
import {
  computeSaggedStringPoints,
  KiteAerodynamics,
} from './KiteAerodynamics';
import { MultiplayerClient } from '../../multiplayer/MultiplayerClient';

export interface KiteFlyingGameOptions {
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

export class KiteFlyingGame implements IGameInstance {
  private readonly options: KiteFlyingGameOptions;
  private sceneManager!: SceneManager;
  private inputManager!: InputManager;
  private cameraManager!: CameraManager;
  private audioManager!: AudioManager;
  private shadowGenerator: ShadowGenerator | null = null;

  private player!: CharacterModel;
  private kiteRoot!: TransformNode;
  private kiteTail!: Mesh;
  private stringMesh!: LinesMesh;
  private aero!: KiteAerodynamics;
  private skyRings: Array<{ mesh: Mesh; collected: boolean }> = [];
  private ambientKites: Array<{ node: TransformNode; basePos: Vector3; phase: number }> = [];

  private settings: GameSettings;
  private readonly anchorPos = { x: 0, y: 1.55, z: 0.4 };
  private isPulling = false;
  private score = 0;
  private ringsCleared = 0;
  private maxAltitude = 0;
  private timeRemaining: number | null;
  private finished = false;
  private matchReported = false;
  private elapsed = 0;

  private bannerTitle: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private hudAccum = 0;
  private disposed = false;

  constructor(options: KiteFlyingGameOptions) {
    this.options = options;
    this.settings = { ...options.settings };
    this.timeRemaining = options.mode === 'challenge' ? 60 : null;
  }

  public async init(): Promise<void> {
    this.sceneManager = new SceneManager(this.options.canvas, this.settings.shadowQuality);
    this.audioManager = new AudioManager();
    this.audioManager.setSettings(
      this.settings.soundEnabled,
      this.settings.soundVolume,
      this.settings.ambienceEnabled
    );
    this.audioManager.startWindAmbience(0.65);

    this.buildRooftopAndSkyline();
    this.buildPlayerKiteAndString();
    this.spawnSkyRings();

    this.aero = new KiteAerodynamics(this.anchorPos, this.settings.regionalRuleSet);

    this.player = new CharacterModel(
      this.sceneManager.scene,
      'kiteFlyer',
      this.options.customization,
      {
        shadowGenerator: this.shadowGenerator,
        spawnPos: new Vector3(0, 0, 0),
      }
    );

    this.cameraManager = new CameraManager(this.sceneManager.scene);
    this.cameraManager.applyGameProfile('kite-flying');
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);
    this.cameraManager.snapBehind(new Vector3(0, 1.4, 1.5), 0);

    this.inputManager = new InputManager(this.options.canvas, {
      onLift: () => {
        this.isPulling = true;
        setTimeout(() => {
          this.isPulling = false;
        }, 350);
      },
      onReset: () => this.resetAttempt(),
      onPause: () => this.options.onPauseRequested(),
      onSwingChargeStart: () => {
        this.isPulling = true;
      },
      onSwingRelease: () => {
        this.isPulling = false;
      },
      onCameraDelta: (dx, dy) => this.cameraManager.rotateBy(dx, dy),
      onCameraZoom: (delta) => this.cameraManager.zoomBy(delta),
    });

    this.showBanner(
      'PATANGBAZI — ROOFTOP SKY',
      'Steer with WASD · Hold LMB (Kheench) to pull & climb · Hold Shift/E (Dheel) to extend line!',
      3.0
    );
    this.sceneManager.onFrame((dt) => this.update(dt));
    this.emitHUD();
  }

  private buildRooftopAndSkyline(): void {
    const scene = this.sceneManager.scene;
    createAtmosphericSky(scene, {
      topHex: '#155DB8',
      midHex: '#5BB6F5',
      horizonHex: '#FFD59E',
      diameter: 420,
    });

    const hemi = new HemisphericLight('kiteHemi', new Vector3(0, 1, 0.2), scene);
    hemi.intensity = 0.82;
    const sun = new DirectionalLight('kiteSun', new Vector3(-0.4, -0.78, 0.45).normalize(), scene);
    sun.position = new Vector3(30, 48, -25);
    sun.intensity = 1.2;

    const mapSize = this.settings.shadowQuality === 'high' ? 2048 : this.settings.shadowQuality === 'medium' ? 1024 : 512;
    this.shadowGenerator = new ShadowGenerator(mapSize, sun);
    this.shadowGenerator.useBlurExponentialShadowMap = this.settings.shadowQuality !== 'low';

    // Player's sunlit Indian terrace rooftop
    const terrace = MeshBuilder.CreateBox('rooftopTerrace', { width: 16, height: 12, depth: 14 }, scene);
    terrace.position = new Vector3(0, -6, 0);
    terrace.material = createSandstonePBR(scene, 'terraceFloor', 6, 6);
    terrace.receiveShadows = true;

    const parapetMat = createStylizedPBR(scene, 'parapetMat', new Color3(0.95, 0.84, 0.68), 0.85);
    const parapets: Array<[number, number, number, number]> = [
      [0, 6.8, 16, 0.45],
      [0, -6.8, 16, 0.45],
      [-7.8, 0, 0.45, 14],
      [7.8, 0, 0.45, 14],
    ];
    parapets.forEach(([px, pz, pw, pd], i) => {
      const p = MeshBuilder.CreateBox(`parapet_${i}`, { width: pw, height: 1.05, depth: pd }, scene);
      p.position = new Vector3(px, 0.52, pz);
      p.material = parapetMat;
      this.shadowGenerator?.addShadowCaster(p, true);
    });

    // Colorful neighboring Indian city rooftops & skyline
    const bColors = [
      new Color3(0.94, 0.78, 0.62),
      new Color3(0.88, 0.62, 0.52),
      new Color3(0.76, 0.86, 0.82),
      new Color3(0.95, 0.86, 0.58),
    ];
    for (let i = 0; i < 22; i++) {
      const bx = (i % 7 - 3) * 18 + ((i * 7) % 5);
      const bz = 24 + Math.floor(i / 7) * 24 + ((i * 5) % 9);
      const bh = 10 + (i % 5) * 4.2;
      const bldg = MeshBuilder.CreateBox(`cityBldg_${i}`, { width: 12, height: bh, depth: 11 }, scene);
      bldg.position = new Vector3(bx, bh / 2 - 12, bz);
      bldg.material = createStylizedPBR(scene, `bldgMat_${i}`, bColors[i % bColors.length], 0.88);
    }

    // Distant ambient festival kites floating in the sky
    const kColors = [
      new Color3(1.0, 0.35, 0.15),
      new Color3(0.98, 0.78, 0.1),
      new Color3(0.15, 0.75, 0.62),
      new Color3(0.92, 0.22, 0.58),
    ];
    for (let k = 0; k < 6; k++) {
      const node = new TransformNode(`ambientKite_${k}`, scene);
      const basePos = new Vector3((k - 2.5) * 18, 18 + (k % 3) * 7, 36 + (k % 2) * 18);
      node.position.copyFrom(basePos);
      const diamond = MeshBuilder.CreateBox(`akMesh_${k}`, { width: 1.5, height: 1.5, depth: 0.06 }, scene);
      diamond.parent = node;
      diamond.rotation.z = Math.PI / 4;
      const km = new StandardMaterial(`akMat_${k}`, scene);
      km.diffuseColor = kColors[k % kColors.length];
      km.emissiveColor = kColors[k % kColors.length].scale(0.35);
      diamond.material = km;
      this.ambientKites.push({ node, basePos, phase: k * 1.1 });
    }
  }

  private buildPlayerKiteAndString(): void {
    const scene = this.sceneManager.scene;
    this.kiteRoot = new TransformNode('playerKiteRoot', scene);

    // Classic diamond Indian Patang
    const sail = MeshBuilder.CreateBox('patangSail', { width: 1.35, height: 1.35, depth: 0.04 }, scene);
    sail.parent = this.kiteRoot;
    sail.rotation.z = Math.PI / 4;
    const sailMat = new StandardMaterial('patangSailMat', scene);
    sailMat.diffuseColor = new Color3(1.0, 0.42, 0.12);
    sailMat.emissiveColor = new Color3(0.35, 0.12, 0.02);
    sail.material = sailMat;

    // Gold inner accent diamond
    const centerDiamond = MeshBuilder.CreateBox('patangCenter', { width: 0.62, height: 0.62, depth: 0.055 }, scene);
    centerDiamond.parent = this.kiteRoot;
    centerDiamond.rotation.z = Math.PI / 4;
    const cMat = new StandardMaterial('patangCenterMat', scene);
    cMat.diffuseColor = new Color3(1.0, 0.82, 0.16);
    cMat.emissiveColor = new Color3(0.3, 0.22, 0.02);
    centerDiamond.material = cMat;

    // Fluttering tail ribbon
    this.kiteTail = MeshBuilder.CreateBox('patangTail', { width: 0.18, height: 1.4, depth: 0.03 }, scene);
    this.kiteTail.parent = this.kiteRoot;
    this.kiteTail.position = new Vector3(0, -1.45, 0);
    const tailMat = new StandardMaterial('patangTailMat', scene);
    tailMat.diffuseColor = new Color3(0.95, 0.18, 0.28);
    tailMat.emissiveColor = new Color3(0.3, 0.05, 0.08);
    this.kiteTail.material = tailMat;

    // Updatable sagged kite string
    const initPts = Array.from({ length: 17 }, () => new Vector3(0, 1.5, 0));
    this.stringMesh = MeshBuilder.CreateLines('patangString', { points: initPts, updatable: true }, scene);
    this.stringMesh.color = new Color3(1.0, 0.96, 0.85);
  }

  private spawnSkyRings(): void {
    const scene = this.sceneManager.scene;
    const ringMat = new StandardMaterial('skyRingMat', scene);
    ringMat.emissiveColor = new Color3(1.0, 0.82, 0.18);
    ringMat.diffuseColor = new Color3(1.0, 0.72, 0.12);

    const positions = [
      new Vector3(0, 13, 18),
      new Vector3(9, 16, 22),
      new Vector3(-9, 15, 21),
      new Vector3(5, 20, 26),
      new Vector3(-7, 19, 25),
      new Vector3(0, 23, 30),
    ];

    this.skyRings = positions.map((pos, i) => {
      const mesh = MeshBuilder.CreateTorus(
        `skyRing_${i}`,
        { diameter: 4.4, thickness: 0.22, tessellation: 24 },
        scene
      );
      mesh.position.copyFrom(pos);
      mesh.rotation.x = Math.PI / 2;
      mesh.material = ringMat;
      return { mesh, collected: false };
    });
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
    this.aero.reset();
    this.showBanner('KITE RELAUNCHED', 'Ride the wind gusts and steer through golden sky rings!', 1.8);
    this.emitHUD();
  }

  public restartMode(): void {
    this.aero.reset();
    this.score = 0;
    this.ringsCleared = 0;
    this.maxAltitude = 0;
    this.timeRemaining = this.options.mode === 'challenge' ? 60 : null;
    this.finished = false;
    this.matchReported = false;
    this.skyRings.forEach((r) => {
      r.collected = false;
      r.mesh.isVisible = true;
    });
    this.emitHUD();
  }

  private showBanner(title: string, sub: string, duration: number): void {
    this.bannerTitle = title;
    this.bannerSubtext = sub;
    this.bannerTimer = duration;
  }

  private update(dt: number): void {
    if (this.disposed) return;
    this.elapsed += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerTitle = null;
        this.bannerSubtext = null;
      }
    }

    if (!this.finished && this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.finished = true;
        this.audioManager.playScoreChime(true);
        if (!this.matchReported) {
          this.matchReported = true;
          this.options.onMatchFinished?.({
            score: this.score,
            bestMetricLabel: `${this.maxAltitude.toFixed(1)}m peak · ${this.ringsCleared} rings`,
            extraAchievementIds: this.score >= 400 ? ['patang_soarer'] : [],
          });
        }
      }
    }

    const move = this.inputManager.getMoveVector();
    const pulling = this.isPulling || this.inputManager.isKeyDown('Space');
    const releasing =
      this.inputManager.isKeyDown('ShiftLeft') ||
      this.inputManager.isKeyDown('ShiftRight') ||
      this.inputManager.isKeyDown('KeyE');

    const aeroState = this.aero.step(dt, {
      steerX: move.x,
      pitchInput: move.z,
      pulling,
      releasing,
    });

    if (aeroState.altitude > this.maxAltitude) {
      this.maxAltitude = aeroState.altitude;
    }

    // Update 3D Kite mesh transform
    const kPos = new Vector3(aeroState.pos.x, aeroState.pos.y, aeroState.pos.z);
    this.kiteRoot.position.copyFrom(kPos);
    this.kiteRoot.rotation.set(-aeroState.pitch * 0.65, 0, -aeroState.roll);
    this.kiteTail.rotation.z = Math.sin(this.elapsed * 14) * 0.28;

    // Update catenary-sagged kite string
    const sagPts = computeSaggedStringPoints(this.anchorPos, aeroState.pos, aeroState.tension, 16);
    MeshBuilder.CreateLines('patangString', {
      points: sagPts.map((p) => new Vector3(p.x, p.y, p.z)),
      instance: this.stringMesh,
    });

    // Check sky ring fly-throughs
    for (const r of this.skyRings) {
      if (r.collected) continue;
      r.mesh.rotation.y += dt * 1.4;
      if (Vector3.Distance(kPos, r.mesh.position) < 2.8) {
        r.collected = true;
        r.mesh.isVisible = false;
        this.ringsCleared += 1;
        this.score += 120;
        this.audioManager.playScoreChime(false);
        this.showBanner('SKY RING CLEARED! +120', `Altitude: ${aeroState.altitude.toFixed(1)}m`, 1.4);
      }
    }

    // Respawn rings if all cleared so free-flight / challenge keeps flowing
    if (this.skyRings.every((r) => r.collected)) {
      this.skyRings.forEach((r) => {
        r.collected = false;
        r.mesh.isVisible = true;
      });
    }

    // Animate distant festival kites
    for (const ak of this.ambientKites) {
      ak.node.position.x = ak.basePos.x + Math.sin(this.elapsed * 0.9 + ak.phase) * 3.2;
      ak.node.position.y = ak.basePos.y + Math.cos(this.elapsed * 1.2 + ak.phase) * 1.6;
      ak.node.rotation.z = Math.sin(this.elapsed * 1.4 + ak.phase) * 0.25;
    }

    const flyerPos = this.player.getPosition();
    const kiteLook = kPos.clone();
    kiteLook.y = Math.max(kiteLook.y, flyerPos.y + 3.0);
    this.player.facePoint(kiteLook);
    // Keep both rooftop flyer and soaring kite framed in an upward sky POV
    this.cameraManager.update(dt, flyerPos, kiteLook, this.isPulling, kiteLook, 0.36);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHUD();
    }
  }

  private emitHUD(): void {
    if (this.disposed) return;
    const st = this.aero.state;
    const windSpeed = Math.hypot(st.wind.x, st.wind.z);

    const hud: UnifiedHUDState = {
      gameId: 'kite-flying',
      mode: this.options.mode,
      phaseLabel: this.finished ? 'Flight Challenge Complete' : 'Soaring Over Rooftops',
      score: this.score,
      attemptLabel: `${this.ringsCleared} Rings`,
      primaryMetricLabel: 'Altitude',
      primaryMetricValue: `${st.altitude.toFixed(1)} m`,
      secondaryMetricLabel: 'Wind / Line',
      secondaryMetricValue: `${windSpeed.toFixed(1)} m/s · ${Math.round(st.stringLength)}m`,
      timerSeconds: this.timeRemaining !== null ? Math.ceil(this.timeRemaining) : null,
      powerRatio: st.tension,
      powerLabel: 'String Tension',
      isCharging: this.isPulling,
      liveBanner: this.bannerTitle,
      bannerSubtext: this.bannerSubtext,
      contextualHint: 'WASD: Steer & pitch · Hold LMB/Space: Pull (Kheench) · Shift/E: Release line (Dheel)',
      fps: this.sceneManager.getFps(),
      isMatchComplete: this.finished,
      matchSummaryTitle: 'Patang Flight Complete!',
      matchSummaryRows: [
        { label: 'Sky Rings Cleared', value: `${this.ringsCleared}`, highlight: true },
        { label: 'Peak Altitude', value: `${this.maxAltitude.toFixed(1)} m` },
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
    this.audioManager?.stopWindAmbience();
    this.inputManager?.dispose();
    this.player?.dispose();
    this.cameraManager?.dispose();
    this.audioManager?.dispose();
    this.sceneManager?.dispose();
  }
}
