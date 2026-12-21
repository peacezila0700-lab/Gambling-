declare module 'n8ao' {
  import * as THREE from 'three';
  import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';

  export interface N8AOConfiguration {
    aoSamples: number;
    denoiseSamples: number;
    denoiseRadius: number;
    aoRadius: number;
    distanceFalloff: number;
    intensity: number;
    halfRes: boolean;
    screenSpaceRadius: boolean;
    depthAwareUpsampling: boolean;
    color: THREE.Color;
    gammaCorrection: boolean;
    renderMode: number;
    aoTones: number;
    transparencyAware: boolean;
  }

  export class N8AOPass extends Pass {
    configuration: N8AOConfiguration;
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    setDisplayMode(mode: 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO'): void;
    setSize(width: number, height: number): void;
    dispose(): void;
  }
}
