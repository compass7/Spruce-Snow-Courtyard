import { type ComponentRef, Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import type { BloomEffect, VignetteEffect } from 'postprocessing';
import { envRuntime, requestShadowUpdate, useWorldStore } from '../store/useWorldStore';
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

// Mode B: ALPENSTERN Swiss Alps / Mont Blanc Skiing Game (lazy-mounted on first visit)
import { MontBlancExperience } from '../montblanc/scene/MontBlancExperience';

const OUT_DURATION = 0.52;
const IN_DURATION = 0.62;

interface WorldOrchestratorProps {
  onWarmupProgress?: (progress: number) => void;
  onWarmedUp: () => void;
}

/**
 * Orchestrates the Snow Courtyard Showcase and the Alpine Ski Game inside a single shared
 * WebGL Canvas + unified EffectComposer.
 * - Startup mounts and compiles ONLY the Snow Courtyard so initial load is fast and stutter-free.
 * - The Alpine Ski world mounts lazily behind the opaque SceneTransitionOverlay mist veil
 *   on first entry, then remains resident for instant subsequent switches.
 * - Manages on-demand shadow map updates in Showcase mode so idle frames skip redundant Shadow Passes.
 */
export function WorldOrchestrator({ onWarmupProgress, onWarmedUp }: WorldOrchestratorProps) {
  const { gl, scene, camera } = useThree();
  const activeScene = useAppModeStore((s) => s.activeScene);
  const targetScene = useAppModeStore((s) => s.targetScene);
  const quality = useWorldStore((s) => s.quality);

  const [skiMounted, setSkiMounted] = useState(false);

  const showcaseGroupRef = useRef<THREE.Group>(null);
  const skiGroupRef = useRef<THREE.Group>(null);
  const bloomRef = useRef<ComponentRef<typeof Bloom>>(null);
  const vignetteRef = useRef<ComponentRef<typeof Vignette>>(null);

  const warmupStepRef = useRef(0);
  const notifiedReadyRef = useRef(false);
  const skiCompiledRef = useRef(false);

  // Lazy-mount the Alpine Ski world as soon as the user requests entering Ski Mode
  useEffect(() => {
    if ((targetScene === 'ski' || activeScene === 'ski') && !skiMounted) {
      setSkiMounted(true);
    }
  }, [targetScene, activeScene, skiMounted]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);

    // Fast Showcase-only GPU Shader Pre-Warm behind Opening Curtain
    if (!notifiedReadyRef.current && showcaseGroupRef.current) {
      if (warmupStepRef.current === 0) {
        onWarmupProgress?.(46);
        showcaseGroupRef.current.visible = true;
        gl.shadowMap.autoUpdate = false;
        gl.shadowMap.needsUpdate = true;
        gl.compile(scene, camera);
        warmupStepRef.current = 1;
        onWarmupProgress?.(86);
        return;
      }
      if (warmupStepRef.current === 1) {
        warmupStepRef.current = 2;
        transitionRuntime.warmedUp = true;
        notifiedReadyRef.current = true;
        requestShadowUpdate(4);
        onWarmupProgress?.(100);
        onWarmedUp();
      }
    }

    // Frame-Synchronized Smooth Transition Clock
    if (transitionRuntime.phase === 'out') {
      const nextProgress = Math.min(1, transitionRuntime.progress + dt / OUT_DURATION);

      // Hold behind the opaque mist veil while lazy-mounted Ski scene finishes suspending & compiling
      if (transitionRuntime.targetScene === 'ski' && !skiCompiledRef.current) {
        if (nextProgress >= 0.94) {
          const skiGroup = skiGroupRef.current;
          if (!skiGroup || skiGroup.children.length === 0) {
            transitionRuntime.progress = 0.94;
          } else {
            // Compile ALL Ski shaders (including initially-hidden FX like boost sheen, buff auras,
            // and finish fireworks) once behind the 100% opaque transition mist veil
            if (showcaseGroupRef.current) showcaseGroupRef.current.visible = false;
            skiGroup.visible = true;
            scene.fog = null;
            gl.shadowMap.autoUpdate = true;
            gl.shadowMap.needsUpdate = true;
            const hiddenSkiNodes: THREE.Object3D[] = [];
            skiGroup.traverse((obj) => {
              if (!obj.visible) {
                hiddenSkiNodes.push(obj);
                obj.visible = true;
              }
            });
            gl.compile(scene, camera);
            for (let i = 0; i < hiddenSkiNodes.length; i++) {
              hiddenSkiNodes[i].visible = false;
            }
            skiCompiledRef.current = true;
            transitionRuntime.progress = 1;
            useAppModeStore.getState().completeMidpointSwap();
          }
        } else {
          transitionRuntime.progress = nextProgress;
        }
      } else {
        transitionRuntime.progress = nextProgress;
        if (transitionRuntime.progress >= 1) {
          useAppModeStore.getState().completeMidpointSwap();
        }
      }
    } else if (transitionRuntime.phase === 'in') {
      transitionRuntime.progress = Math.min(1, transitionRuntime.progress + dt / IN_DURATION);
      if (transitionRuntime.progress >= 1) {
        useAppModeStore.getState().completeTransition();
      }
    }

    // On-Demand Shadow Map Scheduling:
    // - Ski Mode: skier and sun frustum move continuously -> autoUpdate = true
    // - Showcase Mode: static when idle -> refresh shadow maps only when lights/gates/time/tree animate
    const isSki = transitionRuntime.activeScene === 'ski';
    if (isSki) {
      if (!gl.shadowMap.autoUpdate) {
        gl.shadowMap.autoUpdate = true;
        gl.shadowMap.needsUpdate = true;
      }
    } else {
      if (gl.shadowMap.autoUpdate) {
        gl.shadowMap.autoUpdate = false;
      }
      if (envRuntime.shadowFramesRemaining > 0) {
        gl.shadowMap.needsUpdate = true;
        envRuntime.shadowFramesRemaining -= 1;
      }
    }

    // Smoothly Morph Unified Post-Processing between Worlds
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

      {/* Mode B: ALPENSTERN Swiss Alps Downhill Skiing Game (lazy-mounted on demand) */}
      {skiMounted && (
        <group ref={skiGroupRef} visible={isSki}>
          <Suspense fallback={null}>
            <MontBlancExperience />
          </Suspense>
        </group>
      )}

      {/* Single Persistent EffectComposer (multisampling=2 keeps crisp edges at half the fill cost) */}
      <EffectComposer multisampling={quality === 'high' ? 2 : 0}>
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
