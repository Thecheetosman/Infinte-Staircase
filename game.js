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
const depthReadoutEl = document.getElementById('depth-readout');

// --- Renderer, Scene, Camera ---
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020203);
scene.fog = new THREE.FogExp2(0x020203, 0.082);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 60);
camera.position.set(0, 1.7, -3.5);
scene.add(camera);

// --- Post-Processing ---
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.42,
  0.6,
  0.78
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// --- Subtle Environment Map for Metal Sheen ---
function createEnvMap() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x030304);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x3a3220 })
  );
  bulb.position.set(0, 4, 0);
  envScene.add(bulb);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
scene.environment = createEnvMap();
scene.environmentIntensity = 0.65;

// --- Procedural Damp Brick Texture ---
function createBrickTextures() {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = bCanvas.width = size;
  cCanvas.height = rCanvas.height = bCanvas.height = size;

  const cCtx = cCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');

  // Mortar base
  cCtx.fillStyle = '#181614';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#252525';
  bCtx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const bh = size / rows;
  const bw = size / cols;
  const mortar = 3;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + offset;
      const y = r * bh;
      const tone = Math.random();
      const red = Math.floor(54 + tone * 26);
      const green = Math.floor(34 + tone * 16);
      const blue = Math.floor(28 + tone * 12);

      cCtx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      cCtx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);

      const bump = Math.floor(170 + Math.random() * 65);
      bCtx.fillStyle = `rgb(${bump}, ${bump}, ${bump})`;
      bCtx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);

      const rough = Math.floor(155 + Math.random() * 65);
      rCtx.fillStyle = `rgb(${rough}, ${rough}, ${rough})`;
      rCtx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);
    }
  }

  // Damp grime streaks & shiny moisture
  for (let i = 0; i < 320; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 6 + Math.random() * 26;
    const h = 24 + Math.random() * 110;
    cCtx.fillStyle = 'rgba(8, 10, 8, 0.22)';
    cCtx.fillRect(x, y, w, h);

    const wet = Math.random() < 0.5 ? 50 : 185;
    rCtx.fillStyle = `rgba(${wet}, ${wet}, ${wet}, 0.35)`;
    rCtx.fillRect(x, y, w, h);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, roughMap, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.5, 1.5);
    t.anisotropy = 4;
  });
  return { map, roughMap, bumpMap };
}

// --- Procedural Metal Grating Texture ---
function createMetalGrateTextures() {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;
  const cCtx = cCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');

  cCtx.fillStyle = '#202428';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7c7c7c';
  rCtx.fillRect(0, 0, size, size);

  // Rust & wear
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    cCtx.fillStyle = Math.random() < 0.35 ? 'rgba(68, 36, 18, 0.25)' : 'rgba(10, 12, 14, 0.25)';
    cCtx.fillRect(x, y, 8 + Math.random() * 22, 8 + Math.random() * 22);
  }

  // Diamond / tread ticks
  cCtx.strokeStyle = '#384048';
  cCtx.lineWidth = 2;
  rCtx.strokeStyle = '#404040';
  rCtx.lineWidth = 2;
  for (let y = 8; y < size; y += 16) {
    for (let x = 8; x < size; x += 16) {
      cCtx.beginPath(); cCtx.moveTo(x - 3, y - 3); cCtx.lineTo(x + 3, y + 3); cCtx.stroke();
      rCtx.beginPath(); rCtx.moveTo(x - 3, y - 3); rCtx.lineTo(x + 3, y + 3); rCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, roughMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
  });
  return { map, roughMap };
}

const brickTex = createBrickTextures();
const grateTex = createMetalGrateTextures();

const brickMat = new THREE.MeshPhysicalMaterial({
  map: brickTex.map,
  roughnessMap: brickTex.roughMap,
  bumpMap: brickTex.bumpMap,
  bumpScale: 0.055,
  roughness: 0.95,
  metalness: 0.08,
  clearcoat: 0.25,
  clearcoatRoughness: 0.45
});

const metalStepMat = new THREE.MeshStandardMaterial({
  map: grateTex.map,
  roughnessMap: grateTex.roughMap,
  bumpMap: grateTex.roughMap,
  bumpScale: 0.03,
  metalness: 0.85,
  roughness: 0.6
});

const metalRailMat = new THREE.MeshStandardMaterial({
  color: 0x22262a,
  metalness: 0.88,
  roughness: 0.42
});

const chainMat = new THREE.MeshStandardMaterial({
  color: 0x2a231e,
  metalness: 0.85,
  roughness: 0.72
});

// --- Yellow Stencil Drawing Helper ---
function drawFloorStencil(canvas, text, options = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  if (options.upsideDown) ctx.rotate(Math.PI);
  else if (options.crooked) ctx.rotate(options.crooked);

  // Faded yellow industrial stencil
  ctx.font = 'bold 116px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(226, 188, 42, 0.88)';
  ctx.fillText(text, 0, 0);

  // Subtle scratched tally marks anomaly
  if (options.tallies) {
    ctx.strokeStyle = 'rgba(226, 188, 42, 0.55)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const tx = 78 + i * 9;
      ctx.beginPath();
      ctx.moveTo(tx, -35);
      ctx.lineTo(tx - 2, 15);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(73, 4);
    ctx.lineTo(112, -25);
    ctx.stroke();
  }

  // Distress/peeling specks over paint
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 85; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.5})`;
    ctx.fillRect(
      (Math.random() - 0.5) * 210,
      (Math.random() - 0.5) * 140,
      2 + Math.random() * 7,
      2 + Math.random() * 14
    );
  }
  ctx.restore();
}

// --- Floor Constants & Shared Geometries ---
const FLOOR_HEIGHT = 4.0;
const CHUNK_POOL_SIZE = 9;

const wallNSGeo = new THREE.BoxGeometry(8.6, FLOOR_HEIGHT, 0.3);
const wallEWGeo = new THREE.BoxGeometry(0.3, FLOOR_HEIGHT, 10.6);
const landingGeo = new THREE.BoxGeometry(8.0, 0.22, 3.0);
const stepGeo = new THREE.BoxGeometry(2.8, 0.08, 0.42);
const stringerGeo = new THREE.BoxGeometry(0.12, 0.24, 4.55);
const railSlopedGeo = new THREE.CylinderGeometry(0.032, 0.032, 4.5, 8);
const railHorizGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.55, 8);
const postGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.98, 8);
const decalGeo = new THREE.PlaneGeometry(2.1, 1.4);

// --- Deterministic Per-Floor Anomaly Generator ---
function getFloorMeta(floorIdx) {
  // Deterministic hash so climbing back up preserves the floor's state
  const h = Math.abs(Math.sin(floorIdx * 12.9898 + 78.233) * 43758.5453) % 1;
  const h2 = Math.abs(Math.sin(floorIdx * 39.346 + 11.135) * 24634.6345) % 1;

  let displayNum = floorIdx;
  let crooked = 0;
  let upsideDown = false;
  let tallies = false;
  let lightState = 'dim'; // 'dim', 'dead', 'flicker', 'red', 'green'
  let hasChains = false;
  let hasWatcher = false;

  if (floorIdx === 0) {
    lightState = 'dim';
  } else if (floorIdx <= 3) {
    lightState = floorIdx % 2 === 1 ? 'dim' : 'dead';
  } else {
    // Lighting variations
    if (h < 0.35) lightState = 'dead';
    else if (h < 0.65) lightState = 'flicker';
    else if (h < 0.86) lightState = 'dim';
    else if (h < 0.94) lightState = 'red';
    else lightState = 'green';

    // Subtle number anomalies
    if (h2 < 0.08) displayNum = floorIdx - 1;       // duplicate previous number
    else if (h2 < 0.13) displayNum = '??';          // glitched stencil
    else if (h2 < 0.18) crooked = (h - 0.5) * 0.28; // tilted stencil
    else if (h2 < 0.22 && floorIdx > 7) upsideDown = true;

    if (h > 0.72 && floorIdx > 4) tallies = true;
    if (h2 > 0.68 && floorIdx > 2) hasChains = true;
    if (floorIdx >= 8 && h > 0.88 && h2 > 0.75) hasWatcher = true;
  }

  const label = typeof displayNum === 'number' ? String(displayNum).padStart(2, '0') : displayNum;
  return { label, crooked, upsideDown, tallies, lightState, hasChains, hasWatcher };
}

// --- Build Chunk Pool ---
function createFloorChunk() {
  const group = new THREE.Group();

  // 4 Brick Shaft Walls
  const nWall = new THREE.Mesh(wallNSGeo, brickMat);
  nWall.position.set(0, -FLOOR_HEIGHT / 2, -5.15);
  nWall.receiveShadow = true;
  group.add(nWall);

  const sWall = new THREE.Mesh(wallNSGeo, brickMat);
  sWall.position.set(0, -FLOOR_HEIGHT / 2, 5.15);
  sWall.receiveShadow = true;
  group.add(sWall);

  const wWall = new THREE.Mesh(wallEWGeo, brickMat);
  wWall.position.set(-4.15, -FLOOR_HEIGHT / 2, 0);
  wWall.receiveShadow = true;
  group.add(wWall);

  const eWall = new THREE.Mesh(wallEWGeo, brickMat);
  eWall.position.set(4.15, -FLOOR_HEIGHT / 2, 0);
  eWall.receiveShadow = true;
  group.add(eWall);

  // North Main Landing (y = 0) & South Mid-Landing (y = -2.0)
  const northLanding = new THREE.Mesh(landingGeo, metalStepMat);
  northLanding.position.set(0, -0.11, -3.5);
  northLanding.receiveShadow = true;
  northLanding.castShadow = true;
  group.add(northLanding);

  const southLanding = new THREE.Mesh(landingGeo, metalStepMat);
  southLanding.position.set(0, -2.11, 3.5);
  southLanding.receiveShadow = true;
  southLanding.castShadow = true;
  group.add(southLanding);

  // Flight 1 (West: z -2 to +2, y 0 to -2)
  const pitchAngle = Math.atan2(2.0, 4.0);
  for (let i = 0; i < 10; i++) {
    const step = new THREE.Mesh(stepGeo, metalStepMat);
    step.position.set(-2.6, -(i + 1) * 0.2 - 0.04, -2.0 + (i + 0.5) * 0.4);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }
  const strW = new THREE.Mesh(stringerGeo, metalRailMat);
  strW.position.set(-1.26, -1.12, 0);
  strW.rotation.x = pitchAngle;
  strW.castShadow = true;
  group.add(strW);

  // Flight 2 (East: z +2 to -2, y -2 to -4)
  for (let i = 0; i < 10; i++) {
    const step = new THREE.Mesh(stepGeo, metalStepMat);
    step.position.set(2.6, -2.0 - (i + 1) * 0.2 - 0.04, 2.0 - (i + 0.5) * 0.4);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }
  const strE = new THREE.Mesh(stringerGeo, metalRailMat);
  strE.position.set(1.26, -3.12, 0);
  strE.rotation.x = -pitchAngle;
  strE.castShadow = true;
  group.add(strE);

  // Central Shaft Metal Railings (casts crisp shadows!)
  // West sloped handrail
  const railW = new THREE.Mesh(railSlopedGeo, metalRailMat);
  railW.position.set(-1.25, -0.05, 0);
  railW.rotation.x = Math.PI / 2 + pitchAngle;
  railW.castShadow = true;
  group.add(railW);

  // East sloped handrail
  const railE = new THREE.Mesh(railSlopedGeo, metalRailMat);
  railE.position.set(1.25, -2.05, 0);
  railE.rotation.x = Math.PI / 2 - pitchAngle;
  railE.castShadow = true;
  group.add(railE);

  // Balusters along both flights
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const zW = -1.9 + t * 3.8;
    const pW = new THREE.Mesh(postGeo, metalRailMat);
    pW.position.set(-1.25, -2.0 * t + 0.46, zW);
    pW.castShadow = true;
    group.add(pW);

    const zE = 1.9 - t * 3.8;
    const pE = new THREE.Mesh(postGeo, metalRailMat);
    pE.position.set(1.25, -2.0 - 2.0 * t + 0.46, zE);
    pE.castShadow = true;
    group.add(pE);
  }

  // Horizontal railings on North & South landing pit edges
  const railN = new THREE.Mesh(railHorizGeo, metalRailMat);
  railN.position.set(0, 0.94, -2.05);
  railN.rotation.z = Math.PI / 2;
  railN.castShadow = true;
  group.add(railN);

  const railS = new THREE.Mesh(railHorizGeo, metalRailMat);
  railS.position.set(0, -1.06, 2.05);
  railS.rotation.z = Math.PI / 2;
  railS.castShadow = true;
  group.add(railS);

  for (let x of [-0.6, 0, 0.6]) {
    const pN = new THREE.Mesh(postGeo, metalRailMat);
    pN.position.set(x, 0.46, -2.05);
    pN.castShadow = true;
    group.add(pN);

    const pS = new THREE.Mesh(postGeo, metalRailMat);
    pS.position.set(x, -1.54, 2.05);
    pS.castShadow = true;
    group.add(pS);
  }

  // Yellow Stencil Number Decals (North Main Wall + South Mid-Landing Wall)
  const northCanvas = document.createElement('canvas');
  northCanvas.width = 256;
  northCanvas.height = 192;
  const northTex = new THREE.CanvasTexture(northCanvas);
  northTex.colorSpace = THREE.SRGBColorSpace;
  const decalMatN = new THREE.MeshStandardMaterial({
    map: northTex,
    transparent: true,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const northDecal = new THREE.Mesh(decalGeo, decalMatN);
  northDecal.position.set(0, 1.75, -4.98);
  group.add(northDecal);

  const southCanvas = document.createElement('canvas');
  southCanvas.width = 256;
  southCanvas.height = 192;
  const southTex = new THREE.CanvasTexture(southCanvas);
  southTex.colorSpace = THREE.SRGBColorSpace;
  const decalMatS = new THREE.MeshStandardMaterial({
    map: southTex,
    transparent: true,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const southDecal = new THREE.Mesh(decalGeo, decalMatS);
  southDecal.position.set(0, -0.25, 4.98);
  southDecal.rotation.y = Math.PI;
  group.add(southDecal);

  // Cage Bulb Fixture on North Landing Wall
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc878 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bulbMat);
  bulb.position.set(0, 3.05, -4.85);
  group.add(bulb);

  const cage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.28, 8, 1, true),
    metalRailMat
  );
  cage.material = new THREE.MeshStandardMaterial({ color: 0x181a1c, wireframe: true });
  cage.position.copy(bulb.position);
  group.add(cage);

  const bulbLight = new THREE.PointLight(0xffb860, 0, 10, 1.8);
  bulbLight.position.set(0, 2.85, -4.5);
  group.add(bulbLight);

  // Anomaly Prop 1: Hanging Rusted Chain in Central Shaft
  const chainGroup = new THREE.Group();
  const chainMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.2, 6), chainMat);
  chainMesh.position.set(-0.4, -2.0, 0.3);
  chainGroup.add(chainMesh);
  chainGroup.visible = false;
  group.add(chainGroup);

  // Anomaly Prop 2: Rare Motionless Shadow Silhouette at Far Railing
  const watcher = new THREE.Group();
  const wMat = new THREE.MeshBasicMaterial({ color: 0x030304 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.25, 8), wMat);
  torso.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), wMat);
  head.position.y = 1.52;
  watcher.add(torso, head);
  watcher.position.set(0.3, -2.0, 2.45);
  watcher.visible = false;
  group.add(watcher);

  scene.add(group);

  return {
    group,
    floorIdx: -1,
    northCanvas,
    northTex,
    southCanvas,
    southTex,
    bulbMat,
    bulbLight,
    chainGroup,
    watcher,
    meta: null,
    phase: Math.random() * 20
  };
}

const chunkPool = [];
for (let i = 0; i < CHUNK_POOL_SIZE; i++) {
  chunkPool.push(createFloorChunk());
}

// Top Floor 0 Cap (Ceiling + Sealed Heavy Exit Door + East Pit Railing)
const topCeiling = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.3, 10.6), brickMat);
topCeiling.position.set(0, 3.8, 0);
scene.add(topCeiling);

const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.7, 0.22), metalRailMat);
exitDoor.position.set(-2.5, 1.35, -4.92);
scene.add(exitDoor);

const topEastRail = new THREE.Mesh(railHorizGeo, metalRailMat);
topEastRail.position.set(2.6, 0.94, -2.05);
topEastRail.rotation.z = Math.PI / 2;
topEastRail.castShadow = true;
scene.add(topEastRail);

function updateChunksAroundFloor(centerFloor) {
  const minFloor = Math.max(0, centerFloor - 3);
  const needed = [];
  for (let i = 0; i < CHUNK_POOL_SIZE; i++) needed.push(minFloor + i);

  // Keep chunks already matching needed indices
  const unused = [];
  const covered = new Set();
  for (const ch of chunkPool) {
    if (needed.includes(ch.floorIdx)) {
      covered.add(ch.floorIdx);
    } else {
      unused.push(ch);
    }
  }

  for (const fIdx of needed) {
    if (covered.has(fIdx)) continue;
    const ch = unused.pop();
    ch.floorIdx = fIdx;
    ch.group.position.y = -fIdx * FLOOR_HEIGHT;
    const meta = getFloorMeta(fIdx);
    ch.meta = meta;

    drawFloorStencil(ch.northCanvas, meta.label, {
      upsideDown: meta.upsideDown,
      crooked: meta.crooked,
      tallies: meta.tallies
    });
    ch.northTex.needsUpdate = true;

    drawFloorStencil(ch.southCanvas, meta.label, {
      crooked: -meta.crooked
    });
    ch.southTex.needsUpdate = true;

    ch.chainGroup.visible = meta.hasChains;
    ch.watcher.visible = meta.hasWatcher;

    if (meta.lightState === 'dead') {
      ch.bulbLight.intensity = 0;
      ch.bulbMat.color.setHex(0x181512);
    } else if (meta.lightState === 'red') {
      ch.bulbLight.color.setHex(0xd92618);
      ch.bulbLight.intensity = 2.6;
      ch.bulbMat.color.setHex(0xff3020);
    } else if (meta.lightState === 'green') {
      ch.bulbLight.color.setHex(0x6ad98a);
      ch.bulbLight.intensity = 2.4;
      ch.bulbMat.color.setHex(0x7aff9c);
    } else {
      ch.bulbLight.color.setHex(0xffb860);
      ch.bulbLight.intensity = 2.5;
      ch.bulbMat.color.setHex(0xffcb80);
    }
  }

  // Hide watcher if player gets onto the same floor or 1 floor above
  for (const ch of chunkPool) {
    if (ch.meta && ch.meta.hasWatcher) {
      ch.watcher.visible = ch.floorIdx - centerFloor >= 2;
    }
  }
}

updateChunksAroundFloor(0);

// --- Player Flashlight & Dust ---
scene.add(new THREE.AmbientLight(0x060608, 0.25));

const flashlight = new THREE.SpotLight(0xfff1d6, 24, 38, Math.PI / 5.4, 0.52, 1.35);
flashlight.position.set(0.16, -0.14, -0.08);
flashlight.target.position.set(0, -0.05, -6);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(1024, 1024);
flashlight.shadow.camera.near = 0.2;
flashlight.shadow.camera.far = 38;
flashlight.shadow.bias = -0.0005;
camera.add(flashlight);
camera.add(flashlight.target);

// Floating Dust Following Player Vertically
const pCount = 450;
const pPos = new Float32Array(pCount * 3);
for (let i = 0; i < pCount; i++) {
  pPos[i * 3] = (Math.random() - 0.5) * 7.5;
  pPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
  pPos[i * 3 + 2] = (Math.random() - 0.5) * 9.5;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const dust = new THREE.Points(
  pGeo,
  new THREE.PointsMaterial({ color: 0xbab4a0, size: 0.035, transparent: true, opacity: 0.35 })
);
scene.add(dust);

// --- Web Audio Synthesizer (Metallic Footsteps + Shaft Echo Anomalies) ---
let audioCtx = null;

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  // Subtle deep stairwell air resonance
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 34;
  gain.gain.value = 0.055;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();

  // Random distant shaft thuds / metallic scrapes
  setInterval(() => {
    if (!audioCtx || audioCtx.state !== 'running' || currentFloor < 2) return;
    if (Math.random() > 0.42) return;
    const now = audioCtx.currentTime;
    const thud = audioCtx.createOscillator();
    const tGain = audioCtx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(75 + Math.random() * 45, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 1.1);

    tGain.gain.setValueAtTime(0.0001, now);
    tGain.gain.linearRampToValueAtTime(0.06, now + 0.03);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

    thud.connect(tGain);
    tGain.connect(audioCtx.destination);
    thud.start(now);
    thud.stop(now + 1.3);
  }, 6500);
}

function playMetalFootstep(volume = 0.12, pitch = 1.0, delay = 0) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime + delay;

  // Short noise clack
  const bufSize = Math.floor(audioCtx.sampleRate * 0.09);
  const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf;

  const flt = audioCtx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.value = 950 * pitch;
  flt.Q.value = 2.0;

  const gain = audioCtx.createGain();
  gain.gain.value = volume;

  src.connect(flt);
  flt.connect(gain);
  gain.connect(audioCtx.destination);
  src.start(now);

  // Subtle hollow metal ring
  const ring = audioCtx.createOscillator();
  const rGain = audioCtx.createGain();
  ring.type = 'sine';
  ring.frequency.setValueAtTime(165 * pitch, now);
  ring.frequency.exponentialRampToValueAtTime(95 * pitch, now + 0.18);
  rGain.gain.setValueAtTime(volume * 0.35, now);
  rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

  ring.connect(rGain);
  rGain.connect(audioCtx.destination);
  ring.start(now);
  ring.stop(now + 0.22);
}

// --- Movement & Seamless Switchback Stair Collision ---
const controls = new PointerLockControls(camera, document.body);
const keys = {};
let flashlightOn = true;
let currentFloor = 0;
let currentFloorY = 0;
let stepAccum = 0;
let flashlightDipTimer = 0;
let wasMoving = false;

function isInsideShaftHole(x, z) {
  return x > -1.45 && x < 1.45 && z > -2.25 && z < 2.25;
}

function tryMovePlayer(prevX, prevZ, nextX, nextZ) {
  // Clamp inside outer brick shaft
  let x = THREE.MathUtils.clamp(nextX, -3.65, 3.65);
  let z = THREE.MathUtils.clamp(nextZ, -4.65, 4.65);

  // Slide around central pit railings
  if (isInsideShaftHole(x, z)) {
    if (!isInsideShaftHole(prevX, z)) x = prevX;
    else if (!isInsideShaftHole(x, prevZ)) z = prevZ;
    else { x = prevX; z = prevZ; }
  }

  // Prevent walking off top Floor 0 East railing
  if (currentFloor === 0 && prevZ < -2.0 && z >= -2.0 && x > 1.1) {
    z = prevZ;
  }

  // Floor index transitions across z = -2.0 on the East flight
  if (prevZ >= -2.0 && z < -2.0 && x > 1.1) {
    currentFloor += 1;
    updateChunksAroundFloor(currentFloor);
  } else if (prevZ < -2.0 && z >= -2.0 && x > 1.1 && currentFloor > 0) {
    currentFloor -= 1;
    updateChunksAroundFloor(currentFloor);
  }

  // Compute exact floor elevation
  const yBase = -currentFloor * FLOOR_HEIGHT;
  let fy = yBase;
  if (z < -2.0) {
    fy = yBase;
  } else if (z > 2.0) {
    fy = yBase - 2.0;
  } else if (x < -1.2) {
    const t = THREE.MathUtils.clamp((z + 2.0) / 4.0, 0, 1);
    fy = yBase - 2.0 * t;
  } else if (x > 1.2) {
    const t = THREE.MathUtils.clamp((2.0 - z) / 4.0, 0, 1);
    fy = yBase - 2.0 - 2.0 * t;
  }

  return { x, z, y: fy };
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
    lightStateEl.textContent = flashlightOn ? 'ON' : 'OFF';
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
    dust.visible = true;
  } else if (level === 'high') {
    renderer.setPixelRatio(Math.min(dpr, 1.25));
    renderer.shadowMap.enabled = true;
    bloomPass.enabled = true;
    dust.visible = true;
  } else if (level === 'medium') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    bloomPass.enabled = false;
    dust.visible = true;
  } else {
    renderer.setPixelRatio(0.75);
    renderer.shadowMap.enabled = false;
    bloomPass.enabled = false;
    dust.visible = false;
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

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (controls.isLocked) {
    const speed = keys['ShiftLeft'] || keys['ShiftRight'] ? 4.4 : 2.6;
    const forward = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    const strafe = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);

    const prevX = camera.position.x;
    const prevZ = camera.position.z;
    const isMoving = forward !== 0 || strafe !== 0;

    if (isMoving) {
      const len = Math.hypot(forward, strafe);
      controls.moveForward((forward / len) * speed * dt);
      controls.moveRight((strafe / len) * speed * dt);

      const res = tryMovePlayer(prevX, prevZ, camera.position.x, camera.position.z);
      camera.position.x = res.x;
      camera.position.z = res.z;
      currentFloorY = res.y;

      const movedDist = Math.hypot(res.x - prevX, res.z - prevZ);
      stepAccum += movedDist;
      if (stepAccum > 0.92) {
        stepAccum = 0;
        playMetalFootstep(0.11, 0.92 + Math.random() * 0.16, 0);
      }

      bobTime += dt * speed * 2.5;
      camera.position.y += (currentFloorY + 1.7 + Math.sin(bobTime) * 0.038 - camera.position.y) * 16 * dt;
    } else {
      // Subtle anomaly: occasional ghost footstep from below right after stopping
      if (wasMoving && currentFloor >= 3 && Math.random() < 0.18) {
        playMetalFootstep(0.05, 0.72, 0.55);
      }
      camera.position.y += (currentFloorY + 1.7 - camera.position.y) * 10 * dt;
    }
    wasMoving = isMoving;

    // Rare flashlight power dip anomaly on deep floors
    if (currentFloor >= 4 && flashlightDipTimer <= 0 && Math.random() < 0.0012) {
      flashlightDipTimer = 1.6;
    }
  }

  // Flashlight flicker / power state
  if (!flashlightOn) {
    flashlight.intensity = 0;
  } else if (flashlightDipTimer > 0) {
    flashlightDipTimer -= dt;
    flashlight.intensity = Math.sin(elapsed * 45) > 0 ? 4.5 : 1.2;
  } else {
    flashlight.intensity = 24;
  }

  // Keep dust centered around player's vertical depth
  dust.position.y = currentFloorY;

  // Animate flickering landing bulbs & swaying chains
  for (const ch of chunkPool) {
    if (!ch.meta) continue;
    if (ch.meta.lightState === 'flicker') {
      const flick = Math.sin(elapsed * 18 + ch.phase) * Math.cos(elapsed * 31 + ch.phase);
      const on = flick < 0.35;
      ch.bulbLight.intensity = on ? 2.5 : 0.25;
      ch.bulbMat.color.setHex(on ? 0xffcb80 : 0x261d12);
    }
    if (ch.chainGroup.visible) {
      ch.chainGroup.rotation.z = Math.sin(elapsed * 0.9 + ch.phase) * 0.04;
    }
  }

  depthReadoutEl.textContent = currentFloor >= 6
    ? 'SIGNAL: INTERFERENCE // READING STENCILS'
    : 'SIGNAL: LOST // READING STENCILS';

  composer.render();
}

renderer.setAnimationLoop(animate);
