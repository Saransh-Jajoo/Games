import {
  Scene,
  PBRMetallicRoughnessMaterial,
  DynamicTexture,
  Color3,
  MeshBuilder,
  StandardMaterial,
  Vector3,
  Mesh,
} from '@babylonjs/core';

/**
 * Reusable PBR Material & Atmosphere library for KhelLok.
 * Produces rich stylized Indian earth, sandstone, terracotta, foliage, wood, stone, and glass marble materials.
 */
export function createDirtPBR(scene: Scene, name = 'khellokDirtPBR', uScale = 14, vScale = 14): PBRMetallicRoughnessMaterial {
  const mat = new PBRMetallicRoughnessMaterial(name, scene);
  const tex = new DynamicTexture(`${name}_tex`, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = '#C59258';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 4.2;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(148, 96, 46, 0.24)'
        : i % 4 === 1
        ? 'rgba(232, 198, 148, 0.22)'
        : 'rgba(176, 126, 72, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.update();
  tex.uScale = uScale;
  tex.vScale = vScale;

  mat.baseTexture = tex;
  mat.metallic = 0.0;
  mat.roughness = 0.92;
  return mat;
}

export function createSandstonePBR(scene: Scene, name = 'khellokSandstonePBR', uScale = 8, vScale = 8): PBRMetallicRoughnessMaterial {
  const mat = new PBRMetallicRoughnessMaterial(name, scene);
  const tex = new DynamicTexture(`${name}_tex`, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = '#D7B382';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle sandstone tile grout lines
  ctx.strokeStyle = 'rgba(140, 98, 58, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180,130,80,0.16)' : 'rgba(248,232,200,0.18)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  tex.update();
  tex.uScale = uScale;
  tex.vScale = vScale;

  mat.baseTexture = tex;
  mat.metallic = 0.02;
  mat.roughness = 0.84;
  return mat;
}

export function createStylizedPBR(
  scene: Scene,
  name: string,
  color: Color3,
  roughness = 0.78,
  metallic = 0.04
): PBRMetallicRoughnessMaterial {
  const mat = new PBRMetallicRoughnessMaterial(name, scene);
  mat.baseColor = color;
  mat.roughness = roughness;
  mat.metallic = metallic;
  return mat;
}

export function createGlassMarblePBR(
  scene: Scene,
  name: string,
  baseColor: Color3,
  swirlColor: Color3
): PBRMetallicRoughnessMaterial {
  const mat = new PBRMetallicRoughnessMaterial(name, scene);
  const tex = new DynamicTexture(`${name}_tex`, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  const baseHex = baseColor.toHexString();
  const swirlHex = swirlColor.toHexString();
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Cat's-eye glass ribbon swirl
  ctx.strokeStyle = swirlHex;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(-20, 60);
  ctx.bezierCurveTo(90, 10, 160, 240, 276, 170);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-20, 74);
  ctx.bezierCurveTo(90, 24, 160, 250, 276, 184);
  ctx.stroke();

  tex.update();
  mat.baseTexture = tex;
  mat.metallic = 0.12;
  mat.roughness = 0.1;
  mat.alpha = 0.92;
  return mat;
}

export function createAtmosphericSky(
  scene: Scene,
  opts: {
    topHex?: string;
    midHex?: string;
    horizonHex?: string;
    sunPosition?: Vector3;
    diameter?: number;
  } = {}
): Mesh[] {
  const meshes: Mesh[] = [];
  const diameter = opts.diameter ?? 320;
  const skyDome = MeshBuilder.CreateSphere('khellokSkyDome', { diameter, segments: 18 }, scene);
  const skyMat = new StandardMaterial('khellokSkyMat', scene);
  skyMat.backFaceCulling = false;
  skyMat.disableLighting = true;

  const skyTex = new DynamicTexture('khellokSkyTex', { width: 64, height: 256 }, scene, false);
  const ctx = skyTex.getContext() as unknown as CanvasRenderingContext2D;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, opts.topHex ?? '#1B6EC8');
  grad.addColorStop(0.45, opts.midHex ?? '#5CB5F6');
  grad.addColorStop(0.72, '#D2ECFF');
  grad.addColorStop(0.88, opts.horizonHex ?? '#FFE6BE');
  grad.addColorStop(1.0, '#F3C78A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  skyTex.update();

  skyMat.emissiveTexture = skyTex;
  skyDome.material = skyMat;
  skyDome.isPickable = false;
  meshes.push(skyDome);

  // Glowing sun disc
  const sun = MeshBuilder.CreateSphere('khellokSun', { diameter: 14, segments: 12 }, scene);
  sun.position = opts.sunPosition ?? new Vector3(68, 72, -45);
  const sunMat = new StandardMaterial('khellokSunMat', scene);
  sunMat.emissiveColor = new Color3(1.0, 0.93, 0.65);
  sunMat.disableLighting = true;
  sun.material = sunMat;
  sun.isPickable = false;
  meshes.push(sun);

  return meshes;
}
