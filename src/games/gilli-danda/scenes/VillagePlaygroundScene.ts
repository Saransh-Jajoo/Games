import {
  Scene,
  Vector3,
  Color3,
  MeshBuilder,
  StandardMaterial,
  DynamicTexture,
  HemisphericLight,
  DirectionalLight,
  ShadowGenerator,
  AbstractMesh,
  Mesh,
  PhysicsShapeType,
} from '@babylonjs/core';
import { PhysicsManager } from '../../../engine/PhysicsManager';
import { GraphicsQuality } from '../../../platform/types';
import { GILLI_DANDA_PHYSICS_CONFIG } from '../config/physicsConfig';

export interface PlaygroundEnvironment {
  sunLight: DirectionalLight;
  shadowGenerator: ShadowGenerator | null;
  cameraColliders: AbstractMesh[];
  interactRing: Mesh;
  updateShadowQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

export function buildVillagePlaygroundScene(
  scene: Scene,
  physics: PhysicsManager,
  shadowQuality: GraphicsQuality
): PlaygroundEnvironment {
  const createdMeshes: AbstractMesh[] = [];
  const cameraColliders: AbstractMesh[] = [];

  // Atmospheric distance fog for depth
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0024;
  scene.fogColor = new Color3(0.76, 0.87, 0.96);

  // Warm Indian afternoon lighting
  const hemiLight = new HemisphericLight('hemiLight', new Vector3(0.1, 1, 0.2), scene);
  hemiLight.intensity = 0.72;
  hemiLight.diffuse = new Color3(1.0, 0.97, 0.9);
  hemiLight.groundColor = new Color3(0.58, 0.44, 0.29);

  const sunLight = new DirectionalLight('sunLight', new Vector3(-0.48, -0.82, 0.32).normalize(), scene);
  sunLight.position = new Vector3(36, 58, -22);
  sunLight.intensity = 1.15;
  sunLight.diffuse = new Color3(1.0, 0.94, 0.8);
  sunLight.specular = new Color3(0.9, 0.85, 0.7);

  let shadowGenerator: ShadowGenerator | null = null;
  const shadowCasters: AbstractMesh[] = [];

  const setupShadows = (quality: GraphicsQuality) => {
    if (shadowGenerator) {
      shadowGenerator.dispose();
      shadowGenerator = null;
    }
    const mapSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;
    shadowGenerator = new ShadowGenerator(mapSize, sunLight);
    shadowGenerator.useBlurExponentialShadowMap = quality !== 'low';
    shadowGenerator.blurKernel = quality === 'high' ? 16 : 8;
    shadowGenerator.darkness = 0.28;
    for (const m of shadowCasters) {
      if (!m.isDisposed()) {
        shadowGenerator.addShadowCaster(m, true);
      }
    }
  };

  // --- Sky dome + Sun + Low-poly clouds ---
  const skyDome = MeshBuilder.CreateSphere('skyDome', { diameter: 310, segments: 16 }, scene);
  const skyMat = new StandardMaterial('skyMat', scene);
  skyMat.backFaceCulling = false;
  skyMat.disableLighting = true;
  const skyTex = new DynamicTexture('skyTex', { width: 64, height: 256 }, scene, false);
  const sCtx = skyTex.getContext();
  const grad = sCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1D74D2');
  grad.addColorStop(0.45, '#59B4F6');
  grad.addColorStop(0.68, '#CBE8FF');
  grad.addColorStop(0.85, '#FFE8C2');
  grad.addColorStop(1.0, '#F5C98E');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 256);
  skyTex.update();
  skyMat.emissiveTexture = skyTex;
  skyDome.material = skyMat;
  skyDome.isPickable = false;
  createdMeshes.push(skyDome);

  // Glowing sun disc
  const sunDisc = MeshBuilder.CreateSphere('sunDisc', { diameter: 14, segments: 10 }, scene);
  sunDisc.position = new Vector3(68, 72, -45);
  const sunMat = new StandardMaterial('sunMat', scene);
  sunMat.emissiveColor = new Color3(1.0, 0.92, 0.62);
  sunMat.disableLighting = true;
  sunDisc.material = sunMat;
  sunDisc.isPickable = false;
  createdMeshes.push(sunDisc);

  // Fluffy low-poly clouds
  const cloudMat = new StandardMaterial('cloudMat', scene);
  cloudMat.diffuseColor = new Color3(1, 0.99, 0.97);
  cloudMat.emissiveColor = new Color3(0.32, 0.32, 0.32);
  cloudMat.specularColor = Color3.Black();
  const cloudPositions = [
    new Vector3(-42, 42, 55),
    new Vector3(32, 48, 82),
    new Vector3(-18, 45, 110),
    new Vector3(62, 38, 28),
    new Vector3(-68, 40, -10),
    new Vector3(12, 52, -38),
  ];
  cloudPositions.forEach((pos, idx) => {
    for (let p = 0; p < 3; p++) {
      const puff = MeshBuilder.CreateIcoSphere(
        `cloud_${idx}_${p}`,
        { radius: 4.5 + (p === 1 ? 2.2 : 0), subdivisions: 1 },
        scene
      );
      puff.position = pos.add(new Vector3((p - 1) * 5.2, p === 1 ? 1.5 : 0, (p % 2) * 2));
      puff.scaling = new Vector3(1.4, 0.65, 1.0);
      puff.material = cloudMat;
      puff.isPickable = false;
      createdMeshes.push(puff);
    }
  });

  // --- Open Dirt Playing Field (Maidan) with procedural warm earth texture ---
  const ground = MeshBuilder.CreateBox(
    'maidanGround',
    { width: 220, height: 1, depth: 240 },
    scene
  );
  ground.position = new Vector3(0, -0.5, 35);
  ground.receiveShadows = true;

  const dirtTex = new DynamicTexture('dirtTex', { width: 512, height: 512 }, scene, true);
  const dCtx = dirtTex.getContext();
  dCtx.fillStyle = '#C9975B';
  dCtx.fillRect(0, 0, 512, 512);
  // Subtle earthen variation specks
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 4.5;
    dCtx.fillStyle = i % 3 === 0 ? 'rgba(166,112,58,0.22)' : 'rgba(229,190,130,0.2)';
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();
  }
  dirtTex.update();
  dirtTex.uScale = 14;
  dirtTex.vScale = 14;

  const groundMat = new StandardMaterial('groundMat', scene);
  groundMat.diffuseTexture = dirtTex;
  groundMat.specularColor = new Color3(0.08, 0.06, 0.04);
  ground.material = groundMat;
  createdMeshes.push(ground);

  // Shaded village spectator pavilion & wooden benches along the east & west sidelines
  const benchMat = new StandardMaterial('spectatorBenchMat', scene);
  benchMat.diffuseColor = new Color3(0.5, 0.3, 0.14);
  const canopyMat = new StandardMaterial('spectatorCanopyMat', scene);
  canopyMat.diffuseColor = new Color3(0.88, 0.32, 0.14);

  [-22, 22].forEach((sideX, sIdx) => {
    for (let b = 0; b < 2; b++) {
      const bz = 6 + b * 14;
      const bench = MeshBuilder.CreateBox(`specBench_${sIdx}_${b}`, { width: 1.1, height: 0.55, depth: 5.2 }, scene);
      bench.position = new Vector3(sideX, 0.28, bz);
      bench.material = benchMat;
      shadowCasters.push(bench);
      createdMeshes.push(bench);

      const canopy = MeshBuilder.CreateBox(`specCanopy_${sIdx}_${b}`, { width: 2.8, height: 0.14, depth: 5.8 }, scene);
      canopy.position = new Vector3(sideX + (sideX < 0 ? -0.4 : 0.4), 2.85, bz);
      canopy.rotation.z = sideX < 0 ? 0.12 : -0.12;
      canopy.material = canopyMat;
      shadowCasters.push(canopy);
      createdMeshes.push(canopy);
    }
  });

  // Static Havok collider for the ground
  physics.createBody(ground, PhysicsShapeType.BOX, {
    mass: 0,
    friction: GILLI_DANDA_PHYSICS_CONFIG.groundFriction,
    restitution: GILLI_DANDA_PHYSICS_CONFIG.restitution,
  });

  // --- Grass patches around the maidan ---
  const grassMat1 = new StandardMaterial('grassMat1', scene);
  grassMat1.diffuseColor = new Color3(0.32, 0.62, 0.24);
  grassMat1.specularColor = Color3.Black();

  const grassMat2 = new StandardMaterial('grassMat2', scene);
  grassMat2.diffuseColor = new Color3(0.42, 0.7, 0.28);
  grassMat2.specularColor = Color3.Black();

  const grassZones: Array<[number, number, number, number]> = [
    [-28, 12, 18, 22],
    [29, 16, 17, 25],
    [-34, 52, 20, 26],
    [35, 58, 22, 28],
    [-22, -11, 20, 10],
    [24, -10, 20, 11],
    [-40, 82, 24, 18],
    [38, 86, 26, 20],
    [0, 102, 72, 18],
  ];
  grassZones.forEach(([gx, gz, gw, gd], i) => {
    const patch = MeshBuilder.CreateCylinder(
      `grassPatch_${i}`,
      { diameter: 1, height: 0.04, tessellation: 10 },
      scene
    );
    patch.scaling = new Vector3(gw, 1, gd);
    patch.position = new Vector3(gx, 0.01, gz);
    patch.material = i % 2 === 0 ? grassMat1 : grassMat2;
    patch.receiveShadows = true;
    patch.isPickable = false;
    createdMeshes.push(patch);
  });

  // --- Clearly Marked Playing Area (Chalk circle, corridor lines, distance markers) ---
  const chalkMat = new StandardMaterial('chalkMat', scene);
  chalkMat.diffuseColor = new Color3(0.97, 0.96, 0.9);
  chalkMat.emissiveColor = new Color3(0.28, 0.28, 0.25);
  chalkMat.specularColor = Color3.Black();

  // Strike circle (guchhi zone) at origin
  const strikeRing = MeshBuilder.CreateTorus(
    'strikeCircle',
    { diameter: 2.8, thickness: 0.09, tessellation: 32 },
    scene
  );
  strikeRing.position = new Vector3(0, 0.02, 0);
  strikeRing.material = chalkMat;
  strikeRing.isPickable = false;
  createdMeshes.push(strikeRing);

  // Small dugout oval (guchhi) right under gilli spawn
  const guchhiMat = new StandardMaterial('guchhiMat', scene);
  guchhiMat.diffuseColor = new Color3(0.48, 0.31, 0.16);
  guchhiMat.specularColor = Color3.Black();
  const guchhi = MeshBuilder.CreateCylinder(
    'guchhiPit',
    { diameter: 0.36, height: 0.03, tessellation: 16 },
    scene
  );
  guchhi.scaling = new Vector3(1.4, 1, 0.7);
  guchhi.position = new Vector3(0, 0.006, 0);
  guchhi.material = guchhiMat;
  guchhi.isPickable = false;
  createdMeshes.push(guchhi);

  // Side corridor chalk lines
  [-14, 14].forEach((xPos, idx) => {
    const line = MeshBuilder.CreateBox(
      `corridorLine_${idx}`,
      { width: 0.14, height: 0.02, depth: 82 },
      scene
    );
    line.position = new Vector3(xPos, 0.015, 41);
    line.material = chalkMat;
    line.isPickable = false;
    createdMeshes.push(line);
  });

  // Distance markers & flags every 10m (10, 20, 30, 40, 50, 60, 75)
  const distances = [10, 20, 30, 40, 50, 60, 75];
  const poleMat = new StandardMaterial('poleMat', scene);
  poleMat.diffuseColor = new Color3(0.45, 0.28, 0.14);

  const flagColors = [
    new Color3(1.0, 0.48, 0.12), // saffron
    new Color3(0.15, 0.68, 0.38), // emerald
    new Color3(0.95, 0.75, 0.12), // marigold
    new Color3(0.88, 0.24, 0.28), // vermilion
  ];

  distances.forEach((dist, idx) => {
    // Ground chalk cross-line
    const crossLine = MeshBuilder.CreateBox(
      `distLine_${dist}`,
      { width: 28, height: 0.018, depth: 0.12 },
      scene
    );
    crossLine.position = new Vector3(0, 0.015, dist);
    crossLine.material = chalkMat;
    crossLine.isPickable = false;
    createdMeshes.push(crossLine);

    // Left & right marker posts with distance boards & flags
    [-14.6, 14.6].forEach((sideX, sIdx) => {
      const pole = MeshBuilder.CreateCylinder(
        `distPole_${dist}_${sIdx}`,
        { diameter: 0.12, height: 2.6, tessellation: 8 },
        scene
      );
      pole.position = new Vector3(sideX, 1.3, dist);
      pole.material = poleMat;
      shadowCasters.push(pole);
      createdMeshes.push(pole);

      // Triangular pennant flag
      const flag = MeshBuilder.CreateBox(
        `distFlag_${dist}_${sIdx}`,
        { width: 0.9, height: 0.45, depth: 0.04 },
        scene
      );
      flag.position = new Vector3(sideX + (sideX < 0 ? -0.45 : 0.45), 2.32, dist);
      const fMat = new StandardMaterial(`flagMat_${dist}_${sIdx}`, scene);
      fMat.diffuseColor = flagColors[idx % flagColors.length];
      fMat.specularColor = Color3.Black();
      flag.material = fMat;
      createdMeshes.push(flag);

      // Painted distance sign
      const sign = MeshBuilder.CreateBox(
        `distSign_${dist}_${sIdx}`,
        { width: 1.25, height: 0.62, depth: 0.08 },
        scene
      );
      sign.position = new Vector3(sideX, 1.45, dist);
      const signTex = new DynamicTexture(
        `signTex_${dist}_${sIdx}`,
        { width: 192, height: 96 },
        scene,
        false
      );
      const ctx = signTex.getContext() as unknown as CanvasRenderingContext2D;
      ctx.fillStyle = '#FFF7E8';
      ctx.fillRect(0, 0, 192, 96);
      ctx.strokeStyle = '#D9531E';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 184, 88);
      ctx.fillStyle = '#2B1810';
      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${dist}m`, 96, 52);
      signTex.update();

      const signMat = new StandardMaterial(`signMat_${dist}_${sIdx}`, scene);
      signMat.diffuseTexture = signTex;
      signMat.specularColor = Color3.Black();
      sign.material = signMat;
      createdMeshes.push(sign);
    });
  });

  // --- Wooden Boundary Fencing around the maidan ---
  const fenceMat = new StandardMaterial('fenceMat', scene);
  fenceMat.diffuseColor = new Color3(0.54, 0.34, 0.18);
  fenceMat.specularColor = Color3.Black();

  const buildFenceSegment = (x1: number, z1: number, x2: number, z2: number, name: string) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const postSpacing = 5.5;
    const numPosts = Math.max(2, Math.floor(length / postSpacing) + 1);

    for (let i = 0; i < numPosts; i++) {
      const t = i / (numPosts - 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const post = MeshBuilder.CreateBox(
        `${name}_post_${i}`,
        { width: 0.22, height: 1.5, depth: 0.22 },
        scene
      );
      post.position = new Vector3(px, 0.75, pz);
      post.material = fenceMat;
      shadowCasters.push(post);
      createdMeshes.push(post);
    }

    [0.55, 1.18].forEach((ry, rIdx) => {
      const rail = MeshBuilder.CreateBox(
        `${name}_rail_${rIdx}`,
        { width: 0.12, height: 0.14, depth: length },
        scene
      );
      rail.position = new Vector3((x1 + x2) / 2, ry, (z1 + z2) / 2);
      rail.rotation.y = angle;
      rail.material = fenceMat;
      cameraColliders.push(rail);
      createdMeshes.push(rail);
    });
  };

  buildFenceSegment(-46, -16, 46, -16, 'fenceSouth');
  buildFenceSegment(-46, 92, 46, 92, 'fenceNorth');
  buildFenceSegment(-46, -16, -46, 92, 'fenceWest');
  buildFenceSegment(46, -16, 46, 92, 'fenceEast');

  // --- Stylized Low-Poly Indian Trees (Neem / Banyan & Coconut Palms) ---
  const trunkMat = new StandardMaterial('trunkMat', scene);
  trunkMat.diffuseColor = new Color3(0.42, 0.27, 0.15);
  trunkMat.specularColor = Color3.Black();

  const canopyMats = [
    new Color3(0.18, 0.52, 0.2),
    new Color3(0.24, 0.58, 0.22),
    new Color3(0.14, 0.45, 0.18),
  ].map((c, idx) => {
    const m = new StandardMaterial(`canopyMat_${idx}`, scene);
    m.diffuseColor = c;
    m.specularColor = Color3.Black();
    return m;
  });

  const createNeemTree = (x: number, z: number, scale: number, idx: number) => {
    const trunk = MeshBuilder.CreateCylinder(
      `neemTrunk_${idx}`,
      { diameterTop: 0.45 * scale, diameterBottom: 0.9 * scale, height: 4.2 * scale, tessellation: 7 },
      scene
    );
    trunk.position = new Vector3(x, 2.1 * scale, z);
    trunk.material = trunkMat;
    shadowCasters.push(trunk);
    cameraColliders.push(trunk);
    createdMeshes.push(trunk);

    const offsets = [
      new Vector3(0, 4.9 * scale, 0),
      new Vector3(1.4 * scale, 4.1 * scale, 0.7 * scale),
      new Vector3(-1.3 * scale, 4.2 * scale, -0.8 * scale),
      new Vector3(0.2 * scale, 4.0 * scale, -1.3 * scale),
    ];
    offsets.forEach((off, cIdx) => {
      const crown = MeshBuilder.CreateIcoSphere(
        `neemCrown_${idx}_${cIdx}`,
        { radius: (cIdx === 0 ? 2.4 : 1.75) * scale, subdivisions: 1 },
        scene
      );
      crown.position = new Vector3(x, 0, z).add(off);
      crown.scaling = new Vector3(1.15, 0.78, 1.15);
      crown.material = canopyMats[(idx + cIdx) % canopyMats.length];
      shadowCasters.push(crown);
      createdMeshes.push(crown);
    });
  };

  const createPalmTree = (x: number, z: number, scale: number, idx: number) => {
    const trunk = MeshBuilder.CreateCylinder(
      `palmTrunk_${idx}`,
      { diameterTop: 0.28 * scale, diameterBottom: 0.56 * scale, height: 7.5 * scale, tessellation: 7 },
      scene
    );
    trunk.position = new Vector3(x, 3.75 * scale, z);
    trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
    trunk.material = trunkMat;
    shadowCasters.push(trunk);
    createdMeshes.push(trunk);

    for (let f = 0; f < 6; f++) {
      const angle = (f / 6) * Math.PI * 2;
      const frond = MeshBuilder.CreateBox(
        `palmFrond_${idx}_${f}`,
        { width: 0.65 * scale, height: 0.1 * scale, depth: 3.2 * scale },
        scene
      );
      frond.position = new Vector3(
        x + Math.sin(angle) * 1.35 * scale,
        7.35 * scale,
        z + Math.cos(angle) * 1.35 * scale
      );
      frond.rotation.y = angle;
      frond.rotation.x = 0.35;
      frond.material = canopyMats[1];
      shadowCasters.push(frond);
      createdMeshes.push(frond);
    }
  };

  const neemCoords: Array<[number, number, number]> = [
    [-36, -6, 1.25],
    [35, -8, 1.15],
    [-42, 22, 1.3],
    [41, 28, 1.2],
    [-40, 62, 1.35],
    [42, 68, 1.25],
    [-25, 98, 1.4],
    [28, 99, 1.3],
    [-55, 40, 1.5],
    [56, 45, 1.45],
  ];
  neemCoords.forEach(([tx, tz, ts], i) => createNeemTree(tx, tz, ts, i));

  const palmCoords: Array<[number, number, number]> = [
    [-50, 8, 1.1],
    [51, 12, 1.15],
    [-52, 76, 1.2],
    [50, 84, 1.1],
    [0, 106, 1.25],
  ];
  palmCoords.forEach(([px, pz, ps], i) => createPalmTree(px, pz, ps, i));

  // --- Distant Indian Village Houses (limewashed walls + terracotta tiled roofs) ---
  const wallPalette = [
    new Color3(0.96, 0.87, 0.7), // warm cream
    new Color3(0.95, 0.76, 0.45), // ochre gold
    new Color3(0.75, 0.89, 0.82), // pastel mint
    new Color3(0.93, 0.72, 0.63), // terracotta blush
  ];
  const roofMat = new StandardMaterial('roofMat', scene);
  roofMat.diffuseColor = new Color3(0.72, 0.27, 0.16);
  roofMat.specularColor = Color3.Black();

  const doorMat = new StandardMaterial('doorMat', scene);
  doorMat.diffuseColor = new Color3(0.32, 0.18, 0.1);

  const windowMat = new StandardMaterial('windowMat', scene);
  windowMat.diffuseColor = new Color3(0.18, 0.36, 0.52);

  const createVillageHouse = (
    x: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    d: number,
    idx: number
  ) => {
    const wallMat = new StandardMaterial(`wallMat_${idx}`, scene);
    wallMat.diffuseColor = wallPalette[idx % wallPalette.length];
    wallMat.specularColor = Color3.Black();

    const body = MeshBuilder.CreateBox(`houseBody_${idx}`, { width: w, height: h, depth: d }, scene);
    body.position = new Vector3(x, h / 2, z);
    body.rotation.y = rotY;
    body.material = wallMat;
    shadowCasters.push(body);
    cameraColliders.push(body);
    createdMeshes.push(body);

    // Pitched terracotta roof using 4-sided prism/cylinder
    const roof = MeshBuilder.CreateCylinder(
      `houseRoof_${idx}`,
      { diameterTop: 0.4, diameterBottom: Math.max(w, d) * 1.48, height: h * 0.62, tessellation: 4 },
      scene
    );
    roof.position = new Vector3(x, h + h * 0.29, z);
    roof.rotation.y = rotY + Math.PI / 4;
    roof.material = roofMat;
    shadowCasters.push(roof);
    createdMeshes.push(roof);

    // Front wooden doorway
    const door = MeshBuilder.CreateBox(
      `houseDoor_${idx}`,
      { width: 1.4, height: 2.3, depth: 0.16 },
      scene
    );
    door.position = new Vector3(
      x + Math.sin(rotY) * (d / 2 + 0.05),
      1.15,
      z + Math.cos(rotY) * (d / 2 + 0.05)
    );
    door.rotation.y = rotY;
    door.material = doorMat;
    createdMeshes.push(door);

    // Small window
    const win = MeshBuilder.CreateBox(
      `houseWin_${idx}`,
      { width: 1.1, height: 1.0, depth: 0.16 },
      scene
    );
    win.position = new Vector3(
      x + Math.sin(rotY) * (d / 2 + 0.05) + Math.cos(rotY) * (w * 0.26),
      h * 0.56,
      z + Math.cos(rotY) * (d / 2 + 0.05) - Math.sin(rotY) * (w * 0.26)
    );
    win.rotation.y = rotY;
    win.material = windowMat;
    createdMeshes.push(win);
  };

  const houses: Array<[number, number, number, number, number, number]> = [
    [-58, 18, Math.PI / 2, 8.5, 4.4, 6.8],
    [-60, 48, Math.PI / 2.2, 9.5, 4.8, 7.2],
    [-56, 78, Math.PI / 2.4, 7.8, 4.2, 6.5],
    [58, 22, -Math.PI / 2, 9.0, 4.6, 7.0],
    [60, 56, -Math.PI / 1.9, 8.2, 4.3, 6.8],
    [-18, 108, Math.PI, 10.0, 5.0, 7.5],
    [16, 110, Math.PI, 8.8, 4.5, 7.0],
    [0, -34, 0, 9.2, 4.4, 6.8],
  ];
  houses.forEach(([hx, hz, hr, hw, hh, hd], i) => createVillageHouse(hx, hz, hr, hw, hh, hd, i));

  // Distant village temple shikhara silhouette for cultural identity
  const templeBase = MeshBuilder.CreateBox('templeBase', { width: 8, height: 5, depth: 8 }, scene);
  templeBase.position = new Vector3(44, 2.5, 112);
  const templeMat = new StandardMaterial('templeMat', scene);
  templeMat.diffuseColor = new Color3(0.98, 0.78, 0.42);
  templeBase.material = templeMat;
  createdMeshes.push(templeBase);

  const shikhara = MeshBuilder.CreateCylinder(
    'templeShikhara',
    { diameterTop: 0.7, diameterBottom: 6.2, height: 8.5, tessellation: 4 },
    scene
  );
  shikhara.position = new Vector3(44, 9.2, 112);
  shikhara.rotation.y = Math.PI / 4;
  shikhara.material = templeMat;
  createdMeshes.push(shikhara);

  // --- Festive Marigold Bunting Arch near the entrance ---
  const archLeft = MeshBuilder.CreateCylinder('archLeft', { diameter: 0.25, height: 4.5, tessellation: 8 }, scene);
  archLeft.position = new Vector3(-7.5, 2.25, -13.5);
  archLeft.material = poleMat;
  const archRight = MeshBuilder.CreateCylinder('archRight', { diameter: 0.25, height: 4.5, tessellation: 8 }, scene);
  archRight.position = new Vector3(7.5, 2.25, -13.5);
  archRight.material = poleMat;
  createdMeshes.push(archLeft, archRight);

  for (let b = 0; b < 11; b++) {
    const t = b / 10;
    const bx = -7.0 + t * 14.0;
    const sag = Math.sin(t * Math.PI) * 0.75;
    const pennant = MeshBuilder.CreateCylinder(
      `bunting_${b}`,
      { diameterTop: 0.42, diameterBottom: 0.02, height: 0.55, tessellation: 3 },
      scene
    );
    pennant.position = new Vector3(bx, 4.15 - sag, -13.5);
    const bMat = new StandardMaterial(`buntingMat_${b}`, scene);
    bMat.diffuseColor = flagColors[b % flagColors.length];
    bMat.emissiveColor = flagColors[b % flagColors.length].scale(0.2);
    pennant.material = bMat;
    createdMeshes.push(pennant);
  }

  // --- Floating Glowing Interaction Ring around Gilli ---
  const interactRing = MeshBuilder.CreateTorus(
    'gilliInteractRing',
    { diameter: 1.05, thickness: 0.055, tessellation: 28 },
    scene
  );
  interactRing.position = new Vector3(0, 0.05, 0);
  const ringMat = new StandardMaterial('interactRingMat', scene);
  ringMat.emissiveColor = new Color3(1.0, 0.68, 0.14);
  ringMat.diffuseColor = new Color3(1.0, 0.82, 0.25);
  ringMat.alpha = 0.82;
  interactRing.material = ringMat;
  interactRing.isPickable = false;
  createdMeshes.push(interactRing);

  setupShadows(shadowQuality);

  return {
    sunLight,
    shadowGenerator,
    cameraColliders,
    interactRing,
    updateShadowQuality: (quality: GraphicsQuality) => setupShadows(quality),
    dispose: () => {
      if (shadowGenerator) {
        shadowGenerator.dispose();
        shadowGenerator = null;
      }
      for (const m of createdMeshes) {
        if (!m.isDisposed()) {
          m.dispose();
        }
      }
    },
  };
}
