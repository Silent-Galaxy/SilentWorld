import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CasSharpenShader } from './CasSharpenShader.ts';

export class PostProcessPipeline {
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private casPass: ShaderPass | null = null;
  private dpr = 1;
  private viewW = window.innerWidth;
  private viewH = window.innerHeight;
  private casEnabled = false;
  private casStrength = 0.45;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera
  ) {}

  private ensureInit(): void {
    if (this.composer) return;
    const w = Math.max(1, this.viewW);
    const h = Math.max(1, this.viewH);
    this.composerTarget = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, this.composerTarget);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.25)), Math.max(1, Math.floor(h * 0.25))),
      0.22,
      0.45,
      0.92
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.casPass = new ShaderPass(CasSharpenShader);
    this.composer.addPass(this.casPass);
    this.updateCasTexelSize();
  }

  private updateCasTexelSize(): void {
    if (!this.casPass) return;
    const pw = Math.max(1, Math.floor(this.viewW * this.dpr));
    const ph = Math.max(1, Math.floor(this.viewH * this.dpr));
    (this.casPass.uniforms.uTexelSize.value as THREE.Vector2).set(1 / pw, 1 / ph);
    this.casPass.uniforms.uSharpness.value = this.casStrength;
  }

  public setSharpen(enabled: boolean, strength: number): void {
    this.casEnabled = enabled;
    this.casStrength = Math.max(0, Math.min(1, strength));
    if (this.casPass) this.casPass.uniforms.uSharpness.value = this.casStrength;
  }

  public setPixelRatio(dpr: number): void {
    this.dpr = Math.max(0.45, Math.min(1.5, dpr));
    this.composer?.setPixelRatio(this.dpr);
    this.updateCasTexelSize();
  }

  public setSize(w: number, h: number): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.composer?.setSize(this.viewW, this.viewH);
    this.bloomPass?.resolution.set(Math.max(1, Math.floor(this.viewW * 0.25)), Math.max(1, Math.floor(this.viewH * 0.25)));
    this.updateCasTexelSize();
  }

  public render(allowBloom: boolean, bloomStrength: number): void {
    const useBloom = allowBloom && bloomStrength > 0.04;
    if (!useBloom && !this.casEnabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.ensureInit();
    this.bloomPass!.enabled = useBloom;
    if (useBloom) this.bloomPass!.strength = bloomStrength;
    this.casPass!.enabled = this.casEnabled;
    if (this.casEnabled) this.updateCasTexelSize();
    this.composer!.render();
  }

  public dispose(): void {
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.composer = null;
    this.composerTarget = null;
    this.bloomPass = null;
    this.casPass = null;
  }
}