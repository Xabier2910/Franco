import * as THREE from 'three';
import { AutoQuality } from './autoQuality';
import { PRESET_INDEX, QUALITY_LEVELS, QualityLevel } from './qualityLevels';
import type { QualityMode } from '../systems/settings';

/** Renderer, escena, cámara, luz cálida y calidad (automática o fija). */
export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  auto: AutoQuality;
  mode: QualityMode = 'auto';
  level: QualityLevel;
  onQualityChange?: (l: QualityLevel) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2000);
    // Cielo y niebla cálidos de tarde
    const sky = new THREE.Color('#9fd3f0');
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, 300, 1100);
    this.hemi = new THREE.HemisphereLight('#fff1d6', '#6f8a5a', 1.3);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffe2b0', 2.2);
    this.sun.position.set(80, 140, 60);
    this.sun.shadow.camera.left = -40;
    this.sun.shadow.camera.right = 40;
    this.sun.shadow.camera.top = 40;
    this.sun.shadow.camera.bottom = -40;
    this.sun.shadow.camera.far = 400;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);
    this.auto = new AutoQuality(60, 2);
    this.level = QUALITY_LEVELS[2];
    this.applyLevel(this.level);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setMode(mode: QualityMode, targetFps: number) {
    this.mode = mode;
    this.auto.targetFps = targetFps;
    if (mode !== 'auto') this.applyLevel(QUALITY_LEVELS[PRESET_INDEX[mode]]);
    else this.applyLevel(QUALITY_LEVELS[this.auto.level]);
  }

  applyLevel(l: QualityLevel) {
    this.level = l;
    const dpr = Math.min(window.devicePixelRatio || 1, l.pixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = l.shadows;
    this.sun.castShadow = l.shadows;
    if (l.shadows && this.sun.shadow.mapSize.x !== l.shadowMapSize) {
      this.sun.shadow.mapSize.set(l.shadowMapSize, l.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null as any;
    }
    this.camera.far = l.drawDistance;
    const fog = this.scene.fog as THREE.Fog;
    fog.far = l.drawDistance * 0.95;
    fog.near = l.drawDistance * 0.35;
    this.camera.updateProjectionMatrix();
    this.resize();
    this.onQualityChange?.(l);
  }

  /** Llamar cada frame dibujado con el tiempo real entre frames. */
  sampleFrame(frameMs: number, dt: number) {
    if (this.mode === 'auto' && this.auto.sample(frameMs, dt)) this.applyLevel(QUALITY_LEVELS[this.auto.level]);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** La sombra sigue al jugador para usar un mapa pequeño con buena definición. */
  followShadow(target: THREE.Vector3) {
    this.sun.position.set(target.x + 80, target.y + 140, target.z + 60);
    this.sun.target.position.copy(target);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
