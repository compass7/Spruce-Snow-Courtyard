import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { sampleDayNightInto, shouldLightsBeOn } from '../../config/dayNight';
import { envRuntime, requestShadowUpdate, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { damp } from '../../utils/math';

/**
 * Advances continuous 24h lighting, manages Blue Hour / Alpenglow atmospheric snow fog,
 * and keeps smooth Ski-Mode transition state synchronized at 60fps with zero React re-renders.
 */
export function EnvironmentController() {
  const { scene, gl } = useThree();
  const timeSyncAccum = useRef(0);
  const lastAutoLitRef = useRef<boolean | null>(null);
  const showcaseFogRef = useRef<THREE.FogExp2>(new THREE.FogExp2('#143578', 0.0115));

  useFrame((_, rawDt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;

    const dt = Math.min(rawDt, 0.05);
    const world = useWorldStore.getState();

    // Showcase owns its velvety Blue Hour snow-mist fog & balanced cinematic exposure
    if (scene.fog !== showcaseFogRef.current) {
      scene.fog = showcaseFogRef.current;
    }
    gl.toneMappingExposure = damp(gl.toneMappingExposure, 1.12, 5.0, dt);

    // Smooth frost transition override during Showcase <-> Ski swap
    if (transitionRuntime.phase === 'out' && transitionRuntime.targetScene === 'ski') {
      envRuntime.frostOverride = damp(envRuntime.frostOverride, 1.0, 5.5, dt);
    } else {
      envRuntime.frostOverride = damp(envRuntime.frostOverride, 0.0, 4.0, dt);
    }

    // Optional continuous 24h time advancement when Play is toggled on
    if (world.autoTime) {
      const rate = 0.22;
      envRuntime.targetTime = (envRuntime.targetTime + dt * rate) % 24;
      timeSyncAccum.current += dt;
      if (timeSyncAccum.current > 0.2) {
        timeSyncAccum.current = 0;
        world.syncTimeDisplay(envRuntime.targetTime);
      }
    }

    // Shortest-path cyclic damp toward targetTime (smoothly glides on shortcut click or scrub)
    let diff = envRuntime.targetTime - envRuntime.effectiveTime;
    if (diff > 12) diff -= 24;
    if (diff < -12) diff += 24;
    envRuntime.effectiveTime =
      (((envRuntime.effectiveTime + diff * (1 - Math.exp(-6.5 * dt))) % 24) + 24) % 24;

    // Auto-switch courtyard, snowman lantern & Christmas tree lights across dawn/dusk when autoTime is active
    if (world.autoTime) {
      const wantLit = shouldLightsBeOn(envRuntime.effectiveTime);
      if (lastAutoLitRef.current === null || lastAutoLitRef.current !== wantLit) {
        lastAutoLitRef.current = wantLit;
        if (
          world.cabinLit !== wantLit ||
          world.snowmanLanternLit !== wantLit ||
          world.treeLit !== wantLit
        ) {
          world.setDayNightLights(wantLit);
        }
      }
    } else if (lastAutoLitRef.current !== null) {
      lastAutoLitRef.current = null;
    }

    if (world.autoTime || Math.abs(diff) > 0.002) {
      requestShadowUpdate(2);
    }

    // Decay Christmas tree click shake animation
    if (envRuntime.treeShakeTimer > 0) {
      envRuntime.treeShakeTimer = Math.max(0, envRuntime.treeShakeTimer - dt * 1.35);
      requestShadowUpdate(2);
    }

    // Always deep winter snow coverage in the Snow Village Courtyard
    envRuntime.snowCoverage = 1.0;
    envRuntime.christmasDecorFactor = 1.0;
    envRuntime.auroraMultiplier = 1.0;

    // Sample 24h day-night palette
    sampleDayNightInto(envRuntime.effectiveTime, envRuntime.dayNight);

    // Sync atmospheric snow mist fog with day/night + snowfall intensity
    const fog = showcaseFogRef.current;
    fog.color.copy(envRuntime.dayNight.fog);

    const snowFogBase =
      world.snowIntensity === 'blizzard'
        ? 0.0088
        : world.snowIntensity === 'snow'
          ? 0.0068
          : 0.0048;

    const p = transitionRuntime.progress;
    const transitionBoost =
      transitionRuntime.phase === 'out'
        ? 0.012 * p * p
        : transitionRuntime.phase === 'in'
          ? 0.01 * (1 - p) * (1 - p)
          : 0;

    fog.density = damp(fog.density, snowFogBase + transitionBoost, 4.5, dt);
  });

  return null;
}
