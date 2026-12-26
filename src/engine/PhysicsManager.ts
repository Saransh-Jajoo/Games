import {
  Scene,
  Vector3,
  HavokPlugin,
  PhysicsAggregate,
  PhysicsShapeType,
  TransformNode,
  PhysicsMotionType,
} from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';

let havokSingletonPromise: Promise<unknown> | null = null;

function loadHavok(): Promise<unknown> {
  if (!havokSingletonPromise) {
    havokSingletonPromise = HavokPhysics();
  }
  return havokSingletonPromise;
}

export interface RigidBodyOptions {
  mass: number;
  friction?: number;
  restitution?: number;
  linearDamping?: number;
  angularDamping?: number;
  motionType?: PhysicsMotionType;
  startAsleep?: boolean;
}

export class PhysicsManager {
  public plugin: HavokPlugin | null = null;
  private scene: Scene;
  private aggregates: PhysicsAggregate[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
  }

  public async init(gravityY = -9.81, fixedTimestep = 1 / 60): Promise<void> {
    const havokInstance = await loadHavok();
    this.plugin = new HavokPlugin(true, havokInstance);
    this.scene.enablePhysics(new Vector3(0, gravityY, 0), this.plugin);

    const engine = this.scene.getPhysicsEngine();
    if (engine) {
      engine.setTimeStep(fixedTimestep);
    }
  }

  public createBody(
    node: TransformNode,
    shapeType: PhysicsShapeType,
    options: RigidBodyOptions
  ): PhysicsAggregate {
    const aggregate = new PhysicsAggregate(
      node,
      shapeType,
      {
        mass: options.mass,
        friction: options.friction ?? 0.5,
        restitution: options.restitution ?? 0.3,
        startAsleep: options.startAsleep ?? false,
      },
      this.scene
    );

    if (options.linearDamping !== undefined) {
      aggregate.body.setLinearDamping(options.linearDamping);
    }
    if (options.angularDamping !== undefined) {
      aggregate.body.setAngularDamping(options.angularDamping);
    }
    if (options.motionType !== undefined) {
      aggregate.body.setMotionType(options.motionType);
    }

    this.aggregates.push(aggregate);
    return aggregate;
  }

  public dispose(): void {
    for (const agg of this.aggregates) {
      try {
        agg.dispose();
      } catch {
        // ignore already disposed
      }
    }
    this.aggregates = [];
  }
}
