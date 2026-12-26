import { Engine, Scene, Color4 } from '@babylonjs/core';
import { GraphicsQuality } from '../platform/types';

export class SceneManager {
  public readonly engine: Engine;
  public readonly scene: Scene;
  private isPaused = false;
  private isDisposed = false;
  private onResizeBound: () => void;
  private frameCallbacks: Array<(dt: number) => void> = [];

  constructor(canvas: HTMLCanvasElement, quality: GraphicsQuality = 'medium') {
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
    });

    this.applyQualityScaling(quality);

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.52, 0.78, 0.96, 1);
    this.scene.collisionsEnabled = true;

    this.onResizeBound = () => {
      if (!this.isDisposed) {
        this.engine.resize();
      }
    };
    window.addEventListener('resize', this.onResizeBound);
  }

  public applyQualityScaling(quality: GraphicsQuality): void {
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.engine.setHardwareScalingLevel(Math.max(1.25, dpr * 0.85));
    } else if (quality === 'medium') {
      this.engine.setHardwareScalingLevel(Math.max(1.0, dpr > 1.5 ? 1.15 : 1.0));
    } else {
      this.engine.setHardwareScalingLevel(1 / Math.min(dpr, 2));
    }
  }

  public onFrame(cb: (dt: number) => void): () => void {
    this.frameCallbacks.push(cb);
    return () => {
      this.frameCallbacks = this.frameCallbacks.filter((fn) => fn !== cb);
    };
  }

  public startRenderLoop(): void {
    this.engine.runRenderLoop(() => {
      if (this.isDisposed) return;
      const rawDt = this.engine.getDeltaTime() / 1000;
      const dt = Math.min(rawDt, 0.05); // cap delta to prevent tunneling on tab switch

      if (!this.isPaused) {
        for (let i = 0; i < this.frameCallbacks.length; i++) {
          this.frameCallbacks[i](dt);
        }
      }
      this.scene.render();
    });
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    const physicsEngine = this.scene.getPhysicsEngine();
    if (physicsEngine) {
      this.scene.physicsEnabled = !paused;
    }
  }

  public getPaused(): boolean {
    return this.isPaused;
  }

  public getFps(): number {
    return Math.round(this.engine.getFps());
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    window.removeEventListener('resize', this.onResizeBound);
    this.frameCallbacks = [];
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}
