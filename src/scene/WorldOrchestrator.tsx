import { type ComponentRef, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import type { BloomEffect, VignetteEffect } from 'postprocessing';
import { useWorldStore } from '../store/useWorldStore';
import { transitionRuntime, useAppModeStore } from '../store/useAppModeStore';
import { damp } from '../utils/math';

// Mode A: Blue Hour Snow Village Courtyard & Hero Christmas Spruce Showcase
import { EnvironmentController } from './environment/EnvironmentController';
import { CameraDirector } from './CameraDirector';
import { SkyAndAurora } from './environment/SkyAndAurora';
import { DynamicLights } from './environment/DynamicLights';
import { WeatherSystem } from './environment/WeatherSystem';
import { CourtyardTerrain } from './showcase/CourtyardTerrain';
import { HeroChristmasSpruce } from './showcase/HeroChristmasSpruce';
import { SnowCourtyardArchitecture } from './showcase/SnowCourtyardArchitecture';
import { VillageBackdrop } from './showcase/VillageBackdrop';

// Mode B: ALPENSTERN Swiss Alps / Mont Blanc Skiing Game
import { MontBlancExperience } from '../montblanc/scene/MontBlancExperience';

const OUT_DURATION = 0.52;
const IN_DURATION = 0.62;

interface WorldOrchestratorProps {
  onWarmupProgress?: (progress: number) => void;
  onWarmedUp: () => void;
}

/**
 * Keeps both the Blue Hour Snow Courtyard Showcase and the Alpine Ski Game resident inside
 * a single shared WebGL Canvas + unified EffectComposer, pre-compiling both worlds'
 * shaders behind the opening curtain so switching between worlds has ZERO stutter.
 */
export function WorldOrchestrator({ onWarmupProgress, onWarmedUp }: WorldOrchestratorProps) {
  const { gl, scene, camera } = useThree();
  const activeScene = useAppModeStore((s) => s.activeScene);
  const quality = useWorldStore((s) => s.quality);

  const showcaseGroupRef = useRef<THREE.Group>(null);
  const skiGroupRef = useRef<THREE.Group>(null);
  const bloomRef = useRef<ComponentRef<typeof Bloom>>(null);
  const vignetteRef = useRef<ComponentRef<typeof Vignette>>(null);

  const warmupStepRef = useRef(0);
  const notifiedReadyRef = useRef(false);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);

    // Multi-Frame GPU Shader Pre-Warm behind Opening Curtain
    if (!notifiedReadyRef.current && showcaseGroupRef.current && skiGroupRef.current) {
      if (warmupStepRef.current === 0) {
        onWarmupProgress?.(34);
        showcaseGroupRef.current.visible = false;
        skiGroupRef.current.visible = true;
        scene.fog = null;
        gl.compile(scene, camera);
        warmupStepRef.current = 1;
        onWarmupProgress?.(64);
        return;
      }
      if (warmupStepRef.current === 1) {
        skiGroupRef.current.visible = false;
        showcaseGroupRef.current.visible = true;
        gl.compile(scene, camera);
        warmupStepRef.current = 2;
        onWarmupProgress?.(92);
        return;
      }
      if (warmupStepRef.current === 2) {
        warmupStepRef.current = 3;
        transitionRuntime.warmedUp = true;
        notifiedReadyRef.current = true;
        onWarmupProgress?.(100);
        onWarmedUp();
      }
    }

    // Frame-Synchronized Smooth Transition Clock
    if (transitionRuntime.phase === 'out') {
      transitionRuntime.progress = Math.min(1, transitionRuntime.progress + dt / OUT_DURATION);
      if (transitionRuntime.progress >= 1) {
        useAppModeStore.getState().completeMidpointSwap();
      }
    } else if (transitionRuntime.phase === 'in') {
      transitionRuntime.progress = Math.min(1, transitionRuntime.progress + dt / IN_DURATION);
      if (transitionRuntime.progress >= 1) {
        useAppModeStore.getState().completeTransition();
      }
    }

    // Smoothly Morph Unified Post-Processing between Worlds
    const isSki = transitionRuntime.activeScene === 'ski';
    const bloomEffect = bloomRef.current as unknown as BloomEffect | null;
    if (bloomEffect) {
      const targetBloom = isSki
        ? 0.44
        : quality === 'low'
          ? 0.0
          : quality === 'medium'
            ? 0.56
            : 0.68;
      bloomEffect.intensity = damp(bloomEffect.intensity, targetBloom, 6.0, dt);
    }
    const vignetteEffect = vignetteRef.current as unknown as VignetteEffect | null;
    if (vignetteEffect) {
      const targetDarkness = isSki ? 0.35 : 0.22;
      vignetteEffect.darkness = damp(vignetteEffect.darkness, targetDarkness, 6.0, dt);
    }
  });

  const isShowcase = activeScene === 'showcase';
  const isSki = activeScene === 'ski';

  return (
    <>
      {/* Mode A: Blue Hour Snow Village Courtyard & Hero Christmas Spruce Showcase */}
      <group ref={showcaseGroupRef} visible={isShowcase}>
        <EnvironmentController />
        <CameraDirector />
        <SkyAndAurora />
        <DynamicLights />
        <WeatherSystem />
        <CourtyardTerrain />
        <HeroChristmasSpruce />
        <SnowCourtyardArchitecture />
        <VillageBackdrop />
      </group>

      {/* Mode B: ALPENSTERN Swiss Alps Downhill Skiing Game */}
      <group ref={skiGroupRef} visible={isSki}>
        <MontBlancExperience />
      </group>

      {/* Single Persistent EffectComposer (zero WebGLRenderTarget teardown on switch) */}
      <EffectComposer multisampling={quality === 'high' ? 4 : 0}>
        <Bloom
          ref={bloomRef}
          mipmapBlur
          luminanceThreshold={0.98}
          luminanceSmoothing={0.26}
          intensity={0.68}
          radius={0.64}
        />
        <Vignette ref={vignetteRef} eskil={false} offset={0.22} darkness={0.22} />
      </EffectComposer>
    </>
  );
}
