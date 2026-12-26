import {
  Scene,
  TransformNode,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
} from '@babylonjs/core';
import { GILLI_DANDA_PHYSICS_CONFIG } from '../config/physicsConfig';

/**
 * Physical wooden Danda (long striking stick) held by the player.
 * Exposes exact world-space segment endpoints for real-time swing collision detection.
 */
export class DandaEntity {
  public readonly root: TransformNode;
  public readonly mesh: Mesh;
  private readonly length: number;
  private readonly handleNode: TransformNode;
  private readonly tipNode: TransformNode;

  constructor(scene: Scene, namePrefix = 'danda') {
    this.length = GILLI_DANDA_PHYSICS_CONFIG.dandaLength;
    const radius = GILLI_DANDA_PHYSICS_CONFIG.dandaRadius;

    this.root = new TransformNode(`${namePrefix}_root`, scene);

    // Tapered wooden stick aligned along local +Y (handle at y=0, tip at y=length)
    this.mesh = MeshBuilder.CreateCylinder(
      `${namePrefix}_stick`,
      {
        diameterTop: radius * 2.15,
        diameterBottom: radius * 1.7,
        height: this.length,
        tessellation: 12,
      },
      scene
    );
    this.mesh.parent = this.root;
    this.mesh.position.y = this.length * 0.42;

    const woodMat = new StandardMaterial(`${namePrefix}_woodMat`, scene);
    woodMat.diffuseColor = new Color3(0.68, 0.44, 0.21);
    woodMat.specularColor = new Color3(0.22, 0.16, 0.1);
    this.mesh.material = woodMat;

    // Decorative grip band near the handle
    const grip = MeshBuilder.CreateCylinder(
      `${namePrefix}_grip`,
      {
        diameter: radius * 2.02,
        height: 0.2,
        tessellation: 12,
      },
      scene
    );
    grip.parent = this.root;
    grip.position.y = 0.06;
    const gripMat = new StandardMaterial(`${namePrefix}_gripMat`, scene);
    gripMat.diffuseColor = new Color3(0.86, 0.24, 0.14);
    gripMat.specularColor = Color3.Black();
    grip.material = gripMat;

    // Tip accent ring for visual clarity during swings
    const tipBand = MeshBuilder.CreateCylinder(
      `${namePrefix}_tipBand`,
      {
        diameter: radius * 2.2,
        height: 0.06,
        tessellation: 12,
      },
      scene
    );
    tipBand.parent = this.root;
    tipBand.position.y = this.length * 0.84;
    const bandMat = new StandardMaterial(`${namePrefix}_bandMat`, scene);
    bandMat.diffuseColor = new Color3(0.98, 0.78, 0.18);
    tipBand.material = bandMat;

    this.handleNode = new TransformNode(`${namePrefix}_handleRef`, scene);
    this.handleNode.parent = this.root;
    this.handleNode.position = new Vector3(0, 0.05, 0);

    this.tipNode = new TransformNode(`${namePrefix}_tipRef`, scene);
    this.tipNode.parent = this.root;
    this.tipNode.position = new Vector3(0, this.length * 0.92, 0);
  }

  public attachTo(handNode: TransformNode): void {
    this.root.parent = handNode;
    this.root.position = new Vector3(0, -0.04, 0.06);
    this.root.rotation = new Vector3(Math.PI * 0.36, 0, -0.18);
  }

  public getWorldSegment(): { start: Vector3; end: Vector3; mid: Vector3 } {
    this.root.computeWorldMatrix(true);
    this.handleNode.computeWorldMatrix(true);
    this.tipNode.computeWorldMatrix(true);
    const start = this.handleNode.getAbsolutePosition().clone();
    const end = this.tipNode.getAbsolutePosition().clone();
    const mid = Vector3.Lerp(start, end, 0.6);
    return { start, end, mid };
  }

  public dispose(): void {
    this.root.dispose(false, true);
  }
}
