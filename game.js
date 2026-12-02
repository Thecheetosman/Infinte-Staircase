import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// --- DOM References ---
const overlay = document.getElementById('overlay');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('start-btn');
const qualitySelect = document.getElementById('quality');
const lightStateEl = document.getElementById('light-state');
const promptEl = document.getElementById('prompt');
const sectorEl = document.getElementById('sector-readout');
const depthWarnEl = document.getElementById('depth-warn');

// --- Renderer, Scene, Camera ---
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const dryFogColor = new THREE.Color(0x02070c);
const wetFogColor = new THREE.Color(0x02171e);
scene.background = dryFogColor.clone();
scene.fog = new THREE.FogExp2(0x02070c, 0.042);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 110);
camera.position.set(0, 1.7, 7.0);
scene.add(camera);

// --- Post-Processing ---
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.46,
  0.65,
  0.76
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// --- Procedural Environment Map ---
function createBunkerEnvMap() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x010306);

  const coolStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 1.4),
    new THREE.MeshBasicMaterial({ color: 0x3a6e8c, side: THREE.DoubleSide })
  );
  coolStrip.position.set(0, 5, 0);
  coolStrip.rotation.x = Math.PI / 2;
  envScene.add(coolStrip);

  const redBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x661510 })
  );
  redBeacon.position.set(-4, 2, -4);
  envScene.add(redBeacon);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}
scene.environment = createBunkerEnvMap();
scene.environmentIntensity = 0.85;

// --- Procedural Wet Metal, Grate & Hazard Textures ---
function createMetalTextures(variant = 'hull') {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;
  const cCtx = cCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');

  if (variant === 'lab') {
    cCtx.fillStyle = '#38444e';
    rCtx.fillStyle = '#999999';
  } else if (variant === 'grate') {
    cCtx.fillStyle = '#181e24';
    rCtx.fillStyle = '#808080';
  } else {
    cCtx.fillStyle = '#242d36';
    rCtx.fillStyle = '#888888';
  }
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 4 + Math.random() * 28;
    const h = 12 + Math.random() * 85;
    const isRust = Math.random() < (variant === 'lab' ? 0.1 : 0.28);
    cCtx.fillStyle = isRust ? 'rgba(72, 36, 20, 0.16)' : 'rgba(8, 12, 18, 0.2)';
    cCtx.fillRect(x, y, w, h);

    const wet = Math.random() < 0.45 ? 42 : 195;
    rCtx.fillStyle = `rgba(${wet}, ${wet}, ${wet}, 0.28)`;
    rCtx.fillRect(x, y, w, h);
  }

  if (variant === 'grate') {
    cCtx.strokeStyle = '#0b0f13';
    cCtx.lineWidth = 4;
    rCtx.strokeStyle = '#cfcfcf';
    rCtx.lineWidth = 4;
    for (let i = 0; i <= size; i += 32) {
      cCtx.beginPath(); cCtx.moveTo(i, 0); cCtx.lineTo(i, size); cCtx.stroke();
      cCtx.beginPath(); cCtx.moveTo(0, i); cCtx.lineTo(size, i); cCtx.stroke();
      rCtx.beginPath(); rCtx.moveTo(i, 0); rCtx.lineTo(i, size); rCtx.stroke();
      rCtx.beginPath(); rCtx.moveTo(0, i); rCtx.lineTo(size, i); rCtx.stroke();
    }
  } else {
    cCtx.strokeStyle = '#10151b';
    cCtx.lineWidth = 3;
    cCtx.strokeRect(4, 4, size - 8, size / 2 - 8);
    cCtx.strokeRect(4, size / 2 + 4, size - 8, size / 2 - 8);
    cCtx.fillStyle = '#47535e';
    for (let x = 20; x < size; x += 64) {
      cCtx.fillRect(x, 14, 5, 5);
      cCtx.fillRect(x, size / 2 - 19, 5, 5);
      cCtx.fillRect(x, size / 2 + 14, 5, 5);
      cCtx.fillRect(x, size - 19, 5, 5);
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, roughMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  });
  return { map, roughMap };
}

function createHazardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#997214';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#14171a';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x - 16, 64);
    ctx.lineTo(x - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

const hullTex = createMetalTextures('hull');
hullTex.map.repeat.set(3, 2);
hullTex.roughMap.repeat.set(3, 2);

const labTex = createMetalTextures('lab');
labTex.map.repeat.set(2, 2);
labTex.roughMap.repeat.set(2, 2);

const grateTex = createMetalTextures('grate');
grateTex.map.repeat.set(4, 10);
grateTex.roughMap.repeat.set(4, 10);

const hullMat = new THREE.MeshPhysicalMaterial({
  map: hullTex.map,
  roughnessMap: hullTex.roughMap,
  bumpMap: hullTex.roughMap,
  bumpScale: 0.035,
  metalness: 0.85,
  roughness: 1.0,
  clearcoat: 0.65,
  clearcoatRoughness: 0.28
});

const labWallMat = new THREE.MeshPhysicalMaterial({
  map: labTex.map,
  roughnessMap: labTex.roughMap,
  bumpMap: labTex.roughMap,
  bumpScale: 0.02,
  metalness: 0.6,
  roughness: 0.88,
  clearcoat: 0.4
});

const darkSteelMat = new THREE.MeshStandardMaterial({
  color: 0x1a222a,
  roughnessMap: hullTex.roughMap,
  metalness: 0.88,
  roughness: 0.62
});

const floorMat = new THREE.MeshPhysicalMaterial({
  map: grateTex.map,
  roughnessMap: grateTex.roughMap,
  bumpMap: grateTex.roughMap,
  bumpScale: 0.04,
  metalness: 0.8,
  roughness: 0.95,
  clearcoat: 0.78,
  clearcoatRoughness: 0.22
});

const hazardMat = new THREE.MeshStandardMaterial({
  map: createHazardTexture(),
  roughness: 0.6,
  metalness: 0.25
});

const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x7cb8cc,
  metalness: 0.08,
  roughness: 0.08,
  transparent: true,
  opacity: 0.22,
  clearcoat: 1.0,
  depthWrite: false
});

// --- Live Canvas Sonar Screen Textures ---
const radarCanvas = document.createElement('canvas');
radarCanvas.width = 256;
radarCanvas.height = 256;
const radarCtx = radarCanvas.getContext('2d');
const radarTex = new THREE.CanvasTexture(radarCanvas);
radarTex.colorSpace = THREE.SRGBColorSpace;

const waveCanvas = document.createElement('canvas');
waveCanvas.width = 256;
waveCanvas.height = 128;
const waveCtx = waveCanvas.getContext('2d');
const waveTex = new THREE.CanvasTexture(waveCanvas);
waveTex.colorSpace = THREE.SRGBColorSpace;

let screenMode = 0;

function updateLiveScreens(elapsed) {
  radarCtx.fillStyle = '#021218';
  radarCtx.fillRect(0, 0, 256, 256);

  const cx = 128, cy = 128;
  radarCtx.strokeStyle = screenMode === 0 ? '#11667a' : '#7a4511';
  radarCtx.lineWidth = 1.5;
  for (let r = 30; r <= 110; r += 26) {
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
    radarCtx.stroke();
  }
  radarCtx.beginPath();
  radarCtx.moveTo(cx - 115, cy); radarCtx.lineTo(cx + 115, cy);
  radarCtx.moveTo(cx, cy - 115); radarCtx.lineTo(cx, cy + 115);
  radarCtx.stroke();

  const angle = elapsed * (screenMode === 0 ? 1.4 : 2.8);
  const grad = radarCtx.createRadialGradient(cx, cy, 5, cx, cy, 112);
  grad.addColorStop(0, screenMode === 0 ? 'rgba(40, 235, 255, 0.55)' : 'rgba(255, 150, 40, 0.55)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  radarCtx.fillStyle = grad;
  radarCtx.beginPath();
  radarCtx.moveTo(cx, cy);
  radarCtx.arc(cx, cy, 112, angle - 0.45, angle);
  radarCtx.closePath();
  radarCtx.fill();

  radarCtx.fillStyle = screenMode === 0 ? '#55f5ff' : '#ffaa44';
  const bx = cx + Math.cos(1.1) * 68;
  const by = cy + Math.sin(1.1) * 68;
  radarCtx.beginPath();
  radarCtx.arc(bx, by, 4 + Math.sin(elapsed * 5) * 1.5, 0, Math.PI * 2);
  radarCtx.fill();

  radarCtx.fillStyle = '#8fd8eb';
  radarCtx.font = '11px monospace';
  radarCtx.fillText(screenMode === 0 ? 'ARRAY: ACTIVE // 4280M' : 'FREQ: HIGH GAIN // ANOMALY', 12, 18);
  radarTex.needsUpdate = true;

  waveCtx.fillStyle = '#031016';
  waveCtx.fillRect(0, 0, 256, 128);
  waveCtx.strokeStyle = '#185468';
  waveCtx.lineWidth = 1;
  for (let y = 24; y < 128; y += 24) {
    waveCtx.beginPath(); waveCtx.moveTo(0, y); waveCtx.lineTo(256, y); waveCtx.stroke();
  }
  waveCtx.strokeStyle = screenMode === 0 ? '#32e6ff' : '#ff8c3a';
  waveCtx.lineWidth = 2;
  waveCtx.beginPath();
  for (let x = 0; x < 256; x += 4) {
    const amp = screenMode === 0 ? 22 : 34;
    const y = 64 + Math.sin(x * 0.08 + elapsed * 4) * amp * Math.sin(x * 0.02 + elapsed);
    if (x === 0) waveCtx.moveTo(x, y);
    else waveCtx.lineTo(x, y);
  }
  waveCtx.stroke();
  waveCtx.fillStyle = '#8fd8eb';
  waveCtx.font = '10px monospace';
  waveCtx.fillText('HYDROPHONE CH-04 TELEMETRY', 10, 15);
  waveTex.needsUpdate = true;
}

const radarScreenMat = new THREE.MeshStandardMaterial({
  map: radarTex,
  emissiveMap: radarTex,
  emissive: 0xffffff,
  emissiveIntensity: 0.9,
  roughness: 0.2
});

const waveScreenMat = new THREE.MeshStandardMaterial({
  map: waveTex,
  emissiveMap: waveTex,
  emissive: 0xffffff,
  emissiveIntensity: 0.9,
  roughness: 0.2
});

// --- World Builders & Registries ---
const walkableZones = [];
const blockedZones = [];
const doors = [];
const interactables = [];
const emergencyLights = [];
const flickeringTubes = [];
const labCeilingLights = [];
const blinkingLEDs = [];

function addBox(w, h, d, x, y, z, mat, cast = false, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  scene.add(m);
  return m;
}

function addWallBlocked(minX, maxX, minZ, maxZ, minY = -10, maxY = 10) {
  blockedZones.push({ minX, maxX, minZ, maxZ, minY, maxY });
}

function addCeilingFixture(x, y, z, rotY = 0, color = 0xc9f2ff, intensity = 12, distance = 16, flicker = false) {
  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.34), darkSteelMat);
  housing.position.set(x, y, z);
  housing.rotation.y = rotY;
  scene.add(housing);

  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: color,
    emissiveIntensity: 1.6,
    roughness: 0.2
  });
  const tube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.18), tubeMat);
  tube.position.set(0, -0.06, 0);
  housing.add(tube);

  const light = new THREE.PointLight(color, intensity, distance, 1.6);
  light.position.set(x, y - 0.3, z);
  scene.add(light);

  const fixture = { light, tubeMat, baseIntensity: intensity, color, phase: Math.random() * 12 };
  if (flicker) flickeringTubes.push(fixture);
  return fixture;
}

function addServerRack(x, y, z, rotY = 0) {
  const rack = addBox(1.1, 2.5, 0.8, x, y + 1.25, z, darkSteelMat, true, true);
  rack.rotation.y = rotY;
  for (let row = 0; row < 4; row++) {
    const isGreen = Math.random() > 0.3;
    const ledMat = new THREE.MeshBasicMaterial({ color: isGreen ? 0x22ff99 : 0xffaa22 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), ledMat);
    led.position.set(-0.32 + (row % 2) * 0.22, -0.5 + row * 0.42, 0.41);
    rack.add(led);
    blinkingLEDs.push({ mat: ledMat, color: isGreen ? 0x22ff99 : 0xffaa22, speed: 2 + Math.random() * 5, phase: Math.random() * 10 });
  }
}

function createDoor(x, y, z, axis, label) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  if (axis === 'x') group.rotation.y = Math.PI / 2;

  const panelGeo = new THREE.BoxGeometry(1.75, 2.9, 0.26);
  const leftPanel = new THREE.Mesh(panelGeo, darkSteelMat);
  leftPanel.position.set(-0.88, 1.45, 0);
  leftPanel.castShadow = true;
  group.add(leftPanel);

  const rightPanel = new THREE.Mesh(panelGeo, darkSteelMat);
  rightPanel.position.set(0.88, 1.45, 0);
  rightPanel.castShadow = true;
  group.add(rightPanel);

  const statusMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  const stripF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.34), statusMat);
  stripF.position.set(0, 2.4, 0);
  group.add(stripF);

  scene.add(group);

  const doorObj = { x, y, z, axis, label, leftPanel, rightPanel, statusMat, isOpen: false, progress: 0 };
  doors.push(doorObj);

  interactables.push({
    pos: new THREE.Vector3(x, y + 1.4, z),
    radius: 2.9,
    getPrompt: () => `[E] ${doorObj.isOpen ? 'CLOSE' : 'OPEN'} ${label}`,
    action: () => {
      if (doorObj.isOpen) {
        const distAxis = axis === 'z' ? Math.abs(camera.position.z - z) : Math.abs(camera.position.x - x);
        if (distAxis < 0.75) return;
      }
      doorObj.isOpen = !doorObj.isOpen;
      playDoorSound(doorObj.isOpen);
    }
  });

  return doorObj;
}

function addEmergencyLight(x, y, z, color = 0xff2614, intensity = 2.4) {
  const bulbMat = new THREE.MeshBasicMaterial({ color });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), bulbMat);
  bulb.position.set(x, y, z);
  scene.add(bulb);

  const pt = new THREE.PointLight(color, intensity, 11, 1.8);
  pt.position.set(x, y - 0.15, z);
  scene.add(pt);
  emergencyLights.push({ pt, bulbMat, base: intensity, color, phase: Math.random() * 10 });
}

function addConsole(x, y, z, rotY, label, useWaveScreen, onUse) {
  const base = addBox(1.5, 1.0, 0.85, x, y + 0.5, z, darkSteelMat, true, true);
  base.rotation.y = rotY;

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.58),
    useWaveScreen ? waveScreenMat : radarScreenMat
  );
  screen.position.set(0, 0.68, 0.05);
  screen.rotation.x = -0.45;
  base.add(screen);

  const glow = new THREE.PointLight(0x28b8d8, 1.6, 5.5, 1.8);
  glow.position.set(x, y + 1.5, z);
  scene.add(glow);

  const half = 0.85;
  addWallBlocked(x - half, x + half, z - half, z + half, y - 0.5, y + 2.5);

  interactables.push({
    pos: new THREE.Vector3(x, y + 1.2, z),
    radius: 2.6,
    getPrompt: () => `[E] ${label}`,
    action: onUse
  });
}

// --- Build Multi-Sector Megastructure ---
const WATER_Y = -2.8;

// 1. Entry Airlock + Central Spine (z: -18.5 to +9.5)
addBox(5.0, 0.2, 28.0, 0, -0.1, -4.5, floorMat);
addBox(5.2, 0.3, 28.0, 0, 3.85, -4.5, hullMat, false, false);

// Spine West & East Wall segments (gap z: -12 to -8)
addBox(0.3, 4.0, 17.5, -2.4, 1.9, 0.75, hullMat, true, true);
addBox(0.3, 4.0, 6.5, -2.4, 1.9, -15.25, hullMat, true, true);
addBox(0.3, 1.0, 4.0, -2.4, 3.4, -10.0, hullMat);

addBox(0.3, 4.0, 17.5, 2.4, 1.9, 0.75, hullMat, true, true);
addBox(0.3, 4.0, 6.5, 2.4, 1.9, -15.25, hullMat, true, true);
addBox(0.3, 1.0, 4.0, 2.4, 3.4, -10.0, hullMat);

// South Airlock Wall + Hazard Strip
addBox(5.0, 4.0, 0.4, 0, 1.9, 9.5, hullMat);
addBox(3.6, 0.02, 0.35, 0, 0.01, 2.4, hazardMat);

// Airlock Door (z = 2.0) & Cistern Door (z = -18.5)
addBox(0.7, 4.0, 0.5, -2.05, 1.9, 2.0, darkSteelMat);
addBox(0.7, 4.0, 0.5, 2.05, 1.9, 2.0, darkSteelMat);
addBox(3.6, 1.1, 0.5, 0, 3.35, 2.0, darkSteelMat);
const doorAirlock = createDoor(0, 0, 2.0, 'z', 'AIRLOCK BULKHEAD');

addBox(0.7, 4.0, 0.5, -2.05, 1.9, -18.5, darkSteelMat);
addBox(0.7, 4.0, 0.5, 2.05, 1.9, -18.5, darkSteelMat);
addBox(3.6, 1.1, 0.5, 0, 3.35, -18.5, darkSteelMat);
addBox(3.6, 0.02, 0.35, 0, 0.01, -18.1, hazardMat);
const doorCistern = createDoor(0, 0, -18.5, 'z', 'CISTERN BLAST DOOR');

// Spine Ribs & Overhead Pipes
for (let z = 7; z >= -16; z -= 3.5) {
  addBox(0.22, 3.7, 0.32, -2.18, 1.85, z, darkSteelMat, true);
  addBox(0.22, 3.7, 0.32, 2.18, 1.85, z, darkSteelMat, true);
  addBox(4.5, 0.25, 0.32, 0, 3.58, z, darkSteelMat, true);
}
for (let x of [-1.4, 1.4]) {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 27, 10), darkSteelMat);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(x, 3.35, -4.5);
  scene.add(pipe);
}

// Entry Airlock Warm Work Light + Broken Flickering Spine Tube
addCeilingFixture(0, 3.65, 6.0, 0, 0xffaa55, 10, 15, false);
addCeilingFixture(0, 3.65, -6.0, Math.PI / 2, 0xc8ebff, 8, 14, true);

walkableZones.push({ minX: -2.05, maxX: 2.05, minZ: 2.3, maxZ: 9.0, y: () => 0, name: 'ENTRY AIRLOCK' });
walkableZones.push({ minX: -1.65, maxX: 1.65, minZ: 1.4, maxZ: 2.6, y: () => 0, door: doorAirlock, name: 'AIRLOCK THRESHOLD' });
walkableZones.push({ minX: -2.05, maxX: 2.05, minZ: -18.2, maxZ: 1.7, y: () => 0, name: 'CENTRAL SPINE' });
walkableZones.push({ minX: -1.65, maxX: 1.65, minZ: -19.2, maxZ: -17.9, y: () => 0, door: doorCistern, name: 'CISTERN BULKHEAD' });

// 2. West Wing: Hydro-Acoustic Science Lab (WELL-LIT)
addBox(5.8, 0.2, 4.2, -5.2, -0.1, -10.0, floorMat);
addBox(5.8, 0.3, 4.4, -5.2, 3.85, -10.0, hullMat);
addBox(5.8, 4.0, 0.3, -5.2, 1.9, -12.1, hullMat);
addBox(5.8, 4.0, 0.3, -5.2, 1.9, -7.9, hullMat);
walkableZones.push({ minX: -7.7, maxX: -1.9, minZ: -11.7, maxZ: -8.3, y: () => 0, name: 'WEST ACCESS CORRIDOR' });

addBox(0.5, 4.0, 0.7, -8.0, 1.9, -11.7, darkSteelMat);
addBox(0.5, 4.0, 0.7, -8.0, 1.9, -8.3, darkSteelMat);
addBox(0.5, 1.1, 3.0, -8.0, 3.35, -10.0, darkSteelMat);
const doorWestLab = createDoor(-8.0, 0, -10.0, 'x', 'HYDRO-ACOUSTIC LAB DOOR');
walkableZones.push({ minX: -8.6, maxX: -7.4, minZ: -11.4, maxZ: -8.6, y: () => 0, door: doorWestLab, name: 'LAB AIRLOCK' });

// Lab Room Structure
addBox(12.2, 0.2, 16.8, -14.0, -0.1, -10.2, floorMat);
addBox(12.4, 0.3, 17.0, -14.0, 4.1, -10.2, labWallMat);
addBox(0.3, 4.2, 17.0, -20.0, 2.0, -10.2, labWallMat, true);
addBox(12.2, 4.2, 0.3, -14.0, 2.0, -1.9, labWallMat, true);
addBox(0.3, 4.2, 6.6, -8.0, 2.0, -5.0, labWallMat, true);
addBox(0.3, 4.2, 6.8, -8.0, 2.0, -15.2, labWallMat, true);

// Lab Observation Window
addBox(12.2, 1.1, 0.3, -14.0, 0.55, -18.5, darkSteelMat);
addBox(12.2, 1.2, 0.3, -14.0, 3.6, -18.5, darkSteelMat);
addBox(2.2, 2.0, 0.3, -9.0, 2.0, -18.5, darkSteelMat);
addBox(2.2, 2.0, 0.3, -19.0, 2.0, -18.5, darkSteelMat);
addBox(8.0, 2.0, 0.08, -14.0, 2.0, -18.5, glassMat, false, false);

walkableZones.push({ minX: -19.5, maxX: -8.3, minZ: -18.0, maxZ: -2.4, y: () => 0, name: 'HYDRO-ACOUSTIC LAB' });

// Overhead Lab Fluorescent Fixtures + Wall Light Switch
let labLightsOn = true;
for (let x of [-11.5, -16.5]) {
  for (let z of [-6.0, -14.0]) {
    labCeilingLights.push(addCeilingFixture(x, 3.9, z, 0, 0xd4f6ff, 12, 17, false));
  }
}

// Wall Breaker Switch Panel inside Lab Door
addBox(0.14, 0.55, 0.36, -8.22, 1.4, -12.3, darkSteelMat);
const labSwitchLed = new THREE.MeshBasicMaterial({ color: 0x22ff99 });
const ledBox = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.14), labSwitchLed);
ledBox.position.set(-8.3, 1.48, -12.3);
scene.add(ledBox);
interactables.push({
  pos: new THREE.Vector3(-8.4, 1.4, -12.3),
  radius: 2.3,
  getPrompt: () => `[E] TURN LAB LIGHTS ${labLightsOn ? 'OFF' : 'ON'}`,
  action: () => {
    labLightsOn = !labLightsOn;
    labCeilingLights.forEach((f) => {
      f.light.intensity = labLightsOn ? f.baseIntensity : 0;
      f.tubeMat.emissiveIntensity = labLightsOn ? 1.6 : 0;
    });
    labSwitchLed.color.setHex(labLightsOn ? 0x22ff99 : 0xff3020);
    playBeep(labLightsOn ? 720 : 380);
  }
});

// Lab Specimen Tanks, Worktable Props, Wall Display & Server Racks
for (let z of [-6.0, -12.5]) {
  addBox(1.1, 0.9, 1.1, -17.5, 0.45, z, darkSteelMat, true);
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 2.2, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x0b4c5e, emissive: 0x0a3845, transparent: true, opacity: 0.65, roughness: 0.1 })
  );
  tank.position.set(-17.5, 2.0, z);
  scene.add(tank);
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({ color: 0x3deeff, emissive: 0x24d4f0, emissiveIntensity: 2.0 })
  );
  core.position.set(-17.5, 2.0, z);
  scene.add(core);
  addWallBlocked(-18.3, -16.7, z - 0.8, z + 0.8);
}

// Lab Central Island Table + Desk Monitors/Equipment
addBox(2.4, 0.9, 5.2, -13.5, 0.45, -10.0, darkSteelMat, true);
addBox(0.7, 0.45, 0.5, -13.5, 1.12, -8.5, darkSteelMat);
const deskScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.3), waveScreenMat);
deskScreen.position.set(-13.14, 1.15, -8.5);
deskScreen.rotation.y = Math.PI / 2;
scene.add(deskScreen);
addBox(0.4, 0.35, 0.8, -13.5, 1.07, -11.2, hazardMat);
addWallBlocked(-14.9, -12.1, -12.8, -7.2);

// Server Racks along South Lab Wall
for (let x of [-11.5, -13.2, -14.9]) {
  addServerRack(x, 0, -2.55, Math.PI);
}
addWallBlocked(-15.8, -10.6, -3.2, -1.9);

// Wall Telemetry Board on West Wall
const wallScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), radarScreenMat);
wallScreen.position.set(-19.8, 2.1, -9.5);
wallScreen.rotation.y = Math.PI / 2;
scene.add(wallScreen);

addConsole(-14.0, 0, -17.1, 0, 'CYCLE LAB SONAR GAIN', false, () => {
  screenMode = (screenMode + 1) % 2;
  playBeep(screenMode === 0 ? 640 : 480);
});

// 3. East Wing: Cryo-Containment Vault (WELL-LIT)
addBox(5.8, 0.2, 4.2, 5.2, -0.1, -10.0, floorMat);
addBox(5.8, 0.3, 4.4, 5.2, 3.85, -10.0, hullMat);
addBox(5.8, 4.0, 0.3, 5.2, 1.9, -12.1, hullMat);
addBox(5.8, 4.0, 0.3, 5.2, 1.9, -7.9, hullMat);
walkableZones.push({ minX: 1.9, maxX: 7.7, minZ: -11.7, maxZ: -8.3, y: () => 0, name: 'EAST ACCESS CORRIDOR' });

addBox(0.5, 4.0, 0.7, 8.0, 1.9, -11.7, darkSteelMat);
addBox(0.5, 4.0, 0.7, 8.0, 1.9, -8.3, darkSteelMat);
addBox(0.5, 1.1, 3.0, 8.0, 3.35, -10.0, darkSteelMat);
const doorCryo = createDoor(8.0, 0, -10.0, 'x', 'CRYO-CONTAINMENT DOOR');
walkableZones.push({ minX: 7.4, maxX: 8.6, minZ: -11.4, maxZ: -8.6, y: () => 0, door: doorCryo, name: 'CRYO AIRLOCK' });

// Cryo Room Structure
addBox(12.2, 0.2, 16.8, 14.0, -0.1, -10.2, floorMat);
addBox(12.4, 0.3, 17.0, 14.0, 4.1, -10.2, hullMat);
addBox(0.3, 4.2, 17.0, 20.0, 2.0, -10.2, hullMat, true);
addBox(12.2, 4.2, 0.3, 14.0, 2.0, -1.9, hullMat, true);
addBox(0.3, 4.2, 6.6, 8.0, 2.0, -5.0, hullMat, true);
addBox(0.3, 4.2, 6.8, 8.0, 2.0, -15.2, hullMat, true);

// Cryo North Window
addBox(12.2, 1.1, 0.3, 14.0, 0.55, -18.5, darkSteelMat);
addBox(12.2, 1.2, 0.3, 14.0, 3.6, -18.5, darkSteelMat);
addBox(2.2, 2.0, 0.3, 9.0, 2.0, -18.5, darkSteelMat);
addBox(2.2, 2.0, 0.3, 19.0, 2.0, -18.5, darkSteelMat);
addBox(8.0, 2.0, 0.08, 14.0, 2.0, -18.5, glassMat, false, false);

walkableZones.push({ minX: 8.3, maxX: 19.5, minZ: -18.0, maxZ: -2.4, y: () => 0, name: 'CRYO-CONTAINMENT VAULT' });

// Cryo Overhead Cold-Blue Lights
addCeilingFixture(12.0, 3.9, -6.5, 0, 0x8be2ff, 11, 17, false);
addCeilingFixture(12.0, 3.9, -13.5, 0, 0x8be2ff, 11, 17, false);
addCeilingFixture(17.0, 3.9, -10.0, Math.PI / 2, 0x8be2ff, 11, 17, true); // slightly flickering cryo bulb

// Frosted Cryo Monoliths + Coolant Pipes + Hazard Bases
const cryoRackMat = new THREE.MeshPhysicalMaterial({ color: 0x3b5868, metalness: 0.75, roughness: 0.35, clearcoat: 0.9 });
for (let z of [-6.0, -12.5]) {
  addBox(1.9, 0.06, 2.6, 16.5, 0.03, z, hazardMat);
  addBox(1.5, 3.2, 2.2, 16.5, 1.6, z, cryoRackMat, true);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 12), darkSteelMat);
  pipe.position.set(16.5, 3.6, z);
  scene.add(pipe);
  addWallBlocked(15.4, 17.6, z - 1.4, z + 1.4);
}

// Liquid Nitrogen Cylinders along Cryo South Wall
const tankBlueMat = new THREE.MeshStandardMaterial({ color: 0x1b465c, metalness: 0.7, roughness: 0.35 });
for (let x of [11.5, 12.2, 12.9, 13.6]) {
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.65, 12), tankBlueMat);
  cyl.position.set(x, 0.82, -2.5);
  cyl.castShadow = true;
  scene.add(cyl);
}
addWallBlocked(11.0, 14.2, -3.0, -1.9);

addConsole(13.5, 0, -17.1, 0, 'PURGE CRYO VENT LINES', true, () => {
  triggerCryoPurge();
  playCryoHiss();
});

// 4. The Great Sonar Cistern (52m wide: x -26..26, z -64..-18.5)
addBox(52.0, 44.0, 0.4, 0, 12, -64.5, hullMat);
addBox(0.4, 44.0, 46.5, -26.0, 12, -41.5, hullMat);
addBox(0.4, 44.0, 46.5, 26.0, 12, -41.5, hullMat);
addBox(52.4, 0.5, 46.5, 0, 34.0, -41.5, hullMat);
addBox(52.4, 0.5, 46.5, 0, -9.0, -41.5, darkSteelMat);

addBox(6.0, 44.0, 0.4, -23.0, 12, -18.5, hullMat);
addBox(6.0, 44.0, 0.4, 23.0, 12, -18.5, hullMat);
addBox(5.8, 44.0, 0.4, -5.3, 12, -18.5, hullMat);
addBox(5.8, 44.0, 0.4, 5.3, 12, -18.5, hullMat);
addBox(40.0, 30.0, 0.4, 0, 19.1, -18.5, hullMat);

for (let x of [-16, 16]) {
  for (let z of [-28, -48]) {
    addBox(1.8, 44, 1.8, x, 12, z, darkSteelMat, true);
  }
}

// Catwalk & Control Platform
addBox(3.8, 0.25, 20.0, 0, -0.1, -28.5, floorMat);
addBox(11.2, 0.3, 8.8, 0, -0.1, -41.8, floorMat);
addBox(11.2, 0.02, 0.35, 0, 0.06, -45.8, hazardMat);

for (let x of [-4.8, 4.8]) {
  for (let z of [-38.2, -45.4]) {
    addBox(0.45, 9.0, 0.45, x, -4.5, z, darkSteelMat);
  }
}

// Control Platform Work Lamps (lighting poles on the railings)
for (let x of [-4.8, 4.8]) {
  addBox(0.12, 2.8, 0.12, x, 1.4, -45.6, darkSteelMat);
  const lampHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.18, 0.25),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb866, emissiveIntensity: 1.5 })
  );
  lampHead.position.set(x, 2.8, -45.6);
  scene.add(lampHead);
  const workPt = new THREE.PointLight(0xffb866, 7.5, 14, 1.7);
  workPt.position.set(x, 2.6, -45.2);
  scene.add(workPt);
}

// Guardrails
addBox(0.08, 0.08, 19.0, 1.85, 1.0, -28.5, darkSteelMat);
addBox(0.08, 0.08, 3.0, -1.85, 1.0, -20.0, darkSteelMat);
addBox(0.08, 0.08, 13.5, -1.85, 1.0, -31.2, darkSteelMat);
addBox(11.2, 0.08, 0.08, 0, 1.0, -46.1, darkSteelMat);
addBox(0.08, 0.08, 8.8, -5.5, 1.0, -41.8, darkSteelMat);
addBox(0.08, 0.08, 8.8, 5.5, 1.0, -41.8, darkSteelMat);

walkableZones.push({ minX: -1.65, maxX: 1.65, minZ: -38.0, maxZ: -18.8, y: () => 0, name: 'CISTERN CATWALK' });
walkableZones.push({ minX: -5.2, maxX: 5.2, minZ: -45.7, maxZ: -37.5, y: () => 0, name: 'ARRAY CONTROL DECK' });

addConsole(0, 0, -44.6, 0, 'FIRE MAIN ARRAY SWEEP', false, () => {
  triggerPing(1.0, 65, 3.6);
  playMegaSonarPing();
  arrayBoostTimer = 5.0;
});

// 5. West Side Catwalk -> Ramp -> Lower Submerged Deck
addBox(7.2, 0.25, 3.2, -5.1, -0.1, -23.0, floorMat);
addBox(7.2, 0.08, 0.08, -5.1, 1.0, -21.5, darkSteelMat);
walkableZones.push({ minX: -8.3, maxX: -1.5, minZ: -24.3, maxZ: -21.7, y: () => 0, name: 'MAINTENANCE ACCESS' });

const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 12.3), floorMat);
rampMesh.position.set(-7.0, -2.875, -29.5);
rampMesh.rotation.x = -Math.atan2(5.5, 11.0);
rampMesh.receiveShadow = true;
scene.add(rampMesh);

walkableZones.push({
  minX: -8.3,
  maxX: -5.7,
  minZ: -35.3,
  maxZ: -23.8,
  y: (_x, z) => -5.5 * THREE.MathUtils.clamp((-24.0 - z) / 11.0, 0, 1),
  name: 'FLOODED DESCENT RAMP'
});

addBox(15.2, 0.3, 11.6, -3.5, -5.65, -40.5, floorMat);
walkableZones.push({ minX: -10.6, maxX: 3.6, minZ: -45.7, maxZ: -34.9, y: () => -5.5, name: 'SUBMERGED PUMP DECK' });

addBox(2.4, 2.2, 2.4, 1.5, -4.4, -41.0, darkSteelMat);
addWallBlocked(0.1, 2.9, -42.4, -39.6, -6.5, -2.0);

let floodlightsOn = false;
const abyssFloodlights = [];
for (let x of [-8, 8]) {
  const fl = new THREE.SpotLight(0x4fd5ff, 0, 55, Math.PI / 3.2, 0.5, 1.2);
  fl.position.set(x, -6.5, -44);
  fl.target.position.set(0, 3.0, -52);
  scene.add(fl);
  scene.add(fl.target);
  abyssFloodlights.push(fl);
}

addConsole(-3.0, -5.5, -44.2, 0, 'TOGGLE ABYSSAL FLOODLIGHTS', true, () => {
  floodlightsOn = !floodlightsOn;
  abyssFloodlights.forEach((l) => (l.intensity = floodlightsOn ? 55 : 0));
  playBeep(floodlightsOn ? 760 : 340);
});

// Indoor Ocean Surface
const waterMat = new THREE.MeshPhysicalMaterial({
  color: 0x031119,
  roughnessMap: hullTex.roughMap,
  bumpMap: hullTex.roughMap,
  bumpScale: 0.08,
  metalness: 0.15,
  roughness: 0.12,
  transparent: true,
  opacity: 0.78,
  clearcoat: 1.0,
  side: THREE.DoubleSide
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(52, 46), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.set(0, WATER_Y, -41.5);
scene.add(water);

// Suspended Colossal Sonar Array Dish
const sonarAssembly = new THREE.Group();
sonarAssembly.position.set(0, 3.5, -53.0);

const dish = new THREE.Mesh(
  new THREE.SphereGeometry(7.2, 32, 16, 0, Math.PI * 2, 0, 0.95),
  new THREE.MeshStandardMaterial({ color: 0x2a3642, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide })
);
dish.rotation.x = Math.PI * 0.72;
sonarAssembly.add(dish);

const coreEmitter = new THREE.Mesh(
  new THREE.CylinderGeometry(0.45, 0.65, 2.8, 16),
  new THREE.MeshStandardMaterial({ color: 0x0a2c38, emissive: 0x1992b5, emissiveIntensity: 1.8, metalness: 0.8, roughness: 0.2 })
);
coreEmitter.position.set(0, -3.2, 2.8);
coreEmitter.rotation.x = Math.PI * 0.25;
sonarAssembly.add(coreEmitter);

for (let x of [-4.5, 4.5]) {
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 30, 8), darkSteelMat);
  cable.position.set(x, 15, 0);
  sonarAssembly.add(cable);
}
scene.add(sonarAssembly);

// --- Global Lights & Particles ---
scene.add(new THREE.AmbientLight(0x0a1824, 0.5));

const flashlight = new THREE.SpotLight(0xd9ecff, 20, 42, Math.PI / 5.5, 0.55, 1.45);
flashlight.position.set(0.18, -0.15, -0.1);
flashlight.target.position.set(0, -0.05, -6);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(1024, 1024);
flashlight.shadow.bias = -0.0005;
camera.add(flashlight);
camera.add(flashlight.target);

addEmergencyLight(1.9, 3.2, 5.5);
addEmergencyLight(1.9, 3.2, -4.0);
addEmergencyLight(1.9, 3.2, -14.5);
addEmergencyLight(1.75, 3.2, -29.0);
addEmergencyLight(-7.0, -3.6, -34.0, 0xff5a20, 3.2);
addEmergencyLight(-2.0, -3.6, -42.0, 0xff5a20, 3.0);

const arrayGlow = new THREE.PointLight(0x1695ba, 12, 36, 1.4);
arrayGlow.position.set(0, 0.5, -50.0);
scene.add(arrayGlow);

const pingLight = new THREE.PointLight(0x38e8ff, 0, 75, 1.0);
scene.add(pingLight);
const pingRingMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0, side: THREE.DoubleSide });
const pingRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.2, 48), pingRingMat);
pingRing.rotation.x = -Math.PI / 2;
scene.add(pingRing);

const pCount = 950;
const pPos = new Float32Array(pCount * 3);
for (let i = 0; i < pCount; i++) {
  pPos[i * 3] = (Math.random() - 0.5) * 48;
  pPos[i * 3 + 1] = -8 + Math.random() * 24;
  pPos[i * 3 + 2] = 9 - Math.random() * 72;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const dustParticles = new THREE.Points(
  pGeo,
  new THREE.PointsMaterial({ color: 0x73a0ba, size: 0.05, transparent: true, opacity: 0.45 })
);
scene.add(dustParticles);

const steamGeo = new THREE.BufferGeometry();
const steamCount = 120;
const steamArr = new Float32Array(steamCount * 3);
for (let i = 0; i < steamCount; i++) {
  steamArr[i * 3] = 13.5 + (Math.random() - 0.5) * 4;
  steamArr[i * 3 + 1] = 0.2 + Math.random() * 2.5;
  steamArr[i * 3 + 2] = -10 + (Math.random() - 0.5) * 6;
}
steamGeo.setAttribute('position', new THREE.BufferAttribute(steamArr, 3));
const steamMat = new THREE.PointsMaterial({ color: 0xcbeeff, size: 0.22, transparent: true, opacity: 0 });
const steamMesh = new THREE.Points(steamGeo, steamMat);
scene.add(steamMesh);
let cryoPurgeTimer = 0;

function triggerCryoPurge() {
  cryoPurgeTimer = 4.0;
}

// --- Web Audio Synthesizer ---
let audioCtx = null;
let masterFilter = null;

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterFilter = audioCtx.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.value = 20000;
  masterFilter.connect(audioCtx.destination);

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 36;
  gain.gain.value = 0.08;
  osc.connect(gain);
  gain.connect(masterFilter);
  osc.start();

  setInterval(() => {
    if (!audioCtx || audioCtx.state !== 'running' || Math.random() > 0.45) return;
    const now = audioCtx.currentTime;
    const creak = audioCtx.createOscillator();
    const cGain = audioCtx.createGain();
    const flt = audioCtx.createBiquadFilter();

    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(62 + Math.random() * 45, now);
    creak.frequency.exponentialRampToValueAtTime(30, now + 2.2);
    flt.type = 'lowpass';
    flt.frequency.value = 175;

    cGain.gain.setValueAtTime(0.0001, now);
    cGain.gain.linearRampToValueAtTime(0.055, now + 0.5);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    creak.connect(flt);
    flt.connect(cGain);
    cGain.connect(masterFilter);
    creak.start(now);
    creak.stop(now + 2.5);
  }, 5500);
}

function playSonarPing(freq = 920) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  [0, 0.75, 1.5].forEach((delay, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq - idx * 14, now + delay);
    osc.frequency.exponentialRampToValueAtTime(freq - 35, now + delay + 1.4);

    const vol = 0.17 / (idx + 1);
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.linearRampToValueAtTime(vol, now + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.5);

    osc.connect(gain);
    gain.connect(masterFilter);
    osc.start(now + delay);
    osc.stop(now + delay + 1.6);
  });
}

function playMegaSonarPing() {
  playSonarPing(410);
}

function playDoorSound(opening) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(opening ? 75 : 120, now);
  osc.frequency.linearRampToValueAtTime(opening ? 130 : 65, now + 0.7);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
  osc.connect(gain);
  gain.connect(masterFilter);
  osc.start(now);
  osc.stop(now + 0.9);
}

function playBeep(freq = 600) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.04, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  osc.connect(gain);
  gain.connect(masterFilter);
  osc.start(now);
  osc.stop(now + 0.15);
}

function playCryoHiss() {
  if (!audioCtx) return;
  const bufferSize = audioCtx.sampleRate * 1.8;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.3;

  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  const flt = audioCtx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.value = 1800;

  const gain = audioCtx.createGain();
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.15);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

  noise.connect(flt);
  flt.connect(gain);
  gain.connect(masterFilter);
  noise.start(now);
}

// --- Movement, Collision & Interaction ---
const controls = new PointerLockControls(camera, document.body);
const keys = {};
let flashlightOn = true;
let currentFloorY = 0;
let pingTimer = 0;
let pingMaxRadius = 42;
let pingMaxDuration = 2.6;
let arrayBoostTimer = 0;
let activeInteractable = null;

function findFloorAt(x, z, refFloorY) {
  let bestZone = null;
  let bestY = refFloorY;

  for (const zone of walkableZones) {
    if (zone.door && zone.door.progress < 0.72) continue;
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      const zy = zone.y(x, z);
      if (Math.abs(zy - refFloorY) < 1.35) {
        bestZone = zone;
        bestY = zy;
        break;
      }
    }
  }
  if (!bestZone) return null;

  const blocked = blockedZones.some(
    (b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && bestY >= b.minY && bestY <= b.maxY
  );
  return blocked ? null : { y: bestY, name: bestZone.name };
}

function triggerPing(intensityScale = 1, maxRadius = 42, duration = 2.6) {
  pingTimer = duration;
  pingMaxDuration = duration;
  pingMaxRadius = maxRadius;
  pingLight.position.copy(camera.position);
  pingLight.userData.scale = intensityScale;
  pingRing.position.set(camera.position.x, currentFloorY + 0.1, camera.position.z);
}

startBtn.addEventListener('click', () => {
  initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  controls.lock();
});

controls.addEventListener('lock', () => {
  overlay.style.display = 'none';
  hud.style.display = 'block';
});

controls.addEventListener('unlock', () => {
  overlay.style.display = 'flex';
  hud.style.display = 'none';
});

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!controls.isLocked) return;

  if (e.code === 'KeyF') {
    flashlightOn = !flashlightOn;
    flashlight.intensity = flashlightOn ? 20 : 0;
    lightStateEl.textContent = flashlightOn ? 'ON' : 'OFF';
  }
  if (e.code === 'KeyQ' && pingTimer <= 0) {
    triggerPing(0.65, 38, 2.4);
    playSonarPing(920);
  }
  if (e.code === 'KeyE' && activeInteractable) {
    activeInteractable.action();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// --- Quality Settings ---
function applyQuality(level) {
  const dpr = window.devicePixelRatio || 1;
  if (level === 'ultra') {
    renderer.setPixelRatio(Math.min(dpr, 2));
    renderer.shadowMap.enabled = true;
    bloomPass.enabled = true;
    dustParticles.visible = true;
    scene.environmentIntensity = 0.95;
  } else if (level === 'high') {
    renderer.setPixelRatio(Math.min(dpr, 1.25));
    renderer.shadowMap.enabled = true;
    bloomPass.enabled = true;
    dustParticles.visible = true;
    scene.environmentIntensity = 0.85;
  } else if (level === 'medium') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    bloomPass.enabled = false;
    dustParticles.visible = true;
    scene.environmentIntensity = 0.7;
  } else {
    renderer.setPixelRatio(0.75);
    renderer.shadowMap.enabled = false;
    bloomPass.enabled = false;
    dustParticles.visible = false;
    scene.environmentIntensity = 0.6;
  }
  composer.setSize(window.innerWidth, window.innerHeight);
}

qualitySelect.addEventListener('change', (e) => applyQuality(e.target.value));
applyQuality(qualitySelect.value);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// --- Main Loop ---
const clock = new THREE.Clock();
let bobTime = 0;
let screenFrame = 0;

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const isSubmerged = camera.position.y < WATER_Y;

  if (controls.isLocked) {
    const baseSpeed = isSubmerged ? 1.65 : 2.8;
    const sprintSpeed = isSubmerged ? 2.4 : 4.9;
    const speed = keys['ShiftLeft'] || keys['ShiftRight'] ? sprintSpeed : baseSpeed;
    const forward = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    const strafe = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);

    const prevX = camera.position.x;
    const prevZ = camera.position.z;

    if (forward !== 0 || strafe !== 0) {
      const len = Math.hypot(forward, strafe);
      controls.moveForward((forward / len) * speed * dt);
      controls.moveRight((strafe / len) * speed * dt);

      if (!findFloorAt(camera.position.x, prevZ, currentFloorY)) camera.position.x = prevX;
      const hit = findFloorAt(camera.position.x, camera.position.z, currentFloorY);
      if (!hit) {
        camera.position.z = prevZ;
      } else {
        currentFloorY = hit.y;
        sectorEl.textContent = `SECTOR: ${hit.name}`;
      }

      bobTime += dt * speed * 2.3;
      const targetY = currentFloorY + 1.7 + Math.sin(bobTime) * (isSubmerged ? 0.055 : 0.035);
      camera.position.y += (targetY - camera.position.y) * 14 * dt;
    } else {
      const targetY = currentFloorY + 1.7 + (isSubmerged ? Math.sin(elapsed * 1.8) * 0.04 : 0);
      camera.position.y += (targetY - camera.position.y) * 8 * dt;
    }

    let nearest = null;
    let bestDist = Infinity;
    for (const item of interactables) {
      const d = camera.position.distanceTo(item.pos);
      if (d < item.radius && d < bestDist) {
        bestDist = d;
        nearest = item;
      }
    }
    activeInteractable = nearest;
    if (nearest) {
      promptEl.textContent = nearest.getPrompt();
      promptEl.style.display = 'block';
    } else {
      promptEl.style.display = 'none';
    }
  }

  // Underwater Fog & Audio Transition
  const targetFog = isSubmerged ? wetFogColor : dryFogColor;
  scene.fog.color.lerp(targetFog, 6 * dt);
  scene.background.copy(scene.fog.color);
  scene.fog.density += ((isSubmerged ? 0.135 : 0.04) - scene.fog.density) * 5 * dt;

  depthWarnEl.textContent = isSubmerged
    ? 'SUBMERGED // SUIT INTEGRITY: HOLDING'
    : 'EXT. PRESSURE: 43.2 MPa // HULL STRAIN DETECTED';
  depthWarnEl.style.color = isSubmerged ? 'rgba(70, 225, 255, 0.88)' : 'rgba(255, 90, 70, 0.82)';

  if (masterFilter && audioCtx) {
    masterFilter.frequency.setTargetAtTime(isSubmerged ? 420 : 20000, audioCtx.currentTime, 0.12);
  }

  // Sliding Blast Doors
  for (const d of doors) {
    const target = d.isOpen ? 1 : 0;
    d.progress += (target - d.progress) * 6 * dt;
    const offset = 0.88 + d.progress * 1.45;
    d.leftPanel.position.x = -offset;
    d.rightPanel.position.x = offset;
    d.statusMat.color.setHex(d.progress > 0.7 ? 0x22e890 : 0xff2a1a);
  }

  // Emergency Lights & Flickering Ceiling Tubes
  for (const el of emergencyLights) {
    const flicker = Math.sin(elapsed * 7 + el.phase) * Math.sin(elapsed * 23 + el.phase);
    const dim = flicker > 0.74;
    el.pt.intensity = dim ? 0.35 : el.base;
    el.bulbMat.color.setHex(dim ? 0x220806 : el.color);
  }

  for (const ft of flickeringTubes) {
    const wave = Math.sin(elapsed * 19 + ft.phase) * Math.cos(elapsed * 37 + ft.phase);
    const off = wave > 0.45;
    ft.light.intensity = off ? 0.4 : ft.baseIntensity;
    ft.tubeMat.emissiveIntensity = off ? 0.1 : 1.6;
  }

  for (const led of blinkingLEDs) {
    const on = Math.sin(elapsed * led.speed + led.phase) > 0;
    led.mat.color.setHex(on ? led.color : 0x071014);
  }

  // Water, Sonar Dish & Live Screens
  hullTex.roughMap.offset.y = elapsed * 0.012;
  water.material.bumpScale = 0.06 + Math.sin(elapsed * 1.4) * 0.02;

  if (arrayBoostTimer > 0) arrayBoostTimer -= dt;
  const spinSpeed = arrayBoostTimer > 0 ? 1.1 : 0.18;
  sonarAssembly.rotation.y = Math.sin(elapsed * spinSpeed) * 0.32;
  sonarAssembly.position.y = 3.5 + Math.sin(elapsed * 0.6) * 0.18;

  screenFrame++;
  if (screenFrame % 3 === 0) updateLiveScreens(elapsed);

  // Cryo Purge Steam
  if (cryoPurgeTimer > 0) {
    cryoPurgeTimer -= dt;
    steamMat.opacity = Math.min(0.45, cryoPurgeTimer * 0.2);
    const pos = steamGeo.attributes.position.array;
    for (let i = 0; i < steamCount; i++) {
      pos[i * 3 + 1] += dt * 0.7;
      if (pos[i * 3 + 1] > 3.6) pos[i * 3 + 1] = 0.2;
    }
    steamGeo.attributes.position.needsUpdate = true;
  } else {
    steamMat.opacity = 0;
  }

  // Sonar Ping Pulse
  if (pingTimer > 0) {
    pingTimer -= dt;
    const p = 1 - pingTimer / pingMaxDuration;
    const radius = 1 + p * pingMaxRadius;
    pingRing.scale.set(radius, radius, 1);
    pingRingMat.opacity = Math.max(0, (1 - p) * 0.65);
    pingLight.intensity = Math.max(0, (1 - p) * 48 * (pingLight.userData.scale || 1));
  } else {
    pingRingMat.opacity = 0;
    pingLight.intensity = 0;
  }

  composer.render();
}

renderer.setAnimationLoop(animate);
