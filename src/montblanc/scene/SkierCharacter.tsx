import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { activeEquipment, liveSkier, useMontBlancStore } from '../store';
import { getSkiCharacter } from '../types';
import { transitionRuntime } from '../../store/useAppModeStore';
import { createRider } from './rider/rig';
import { riderGeometry, riderMaterial, updateLighting } from './rider/skin';

export function SkierCharacter() {
  const selectedCharacterId = useMontBlancStore((s) => s.selectedCharacterId);
  const isSnowboard = useMontBlancStore((s) => activeEquipment(s).gear === 'snowboard');
  const skin = useMemo(() => riderMaterial(), []);

  const rider = useMemo(() => {
    const profile = { ...getSkiCharacter(selectedCharacterId), isSnowboard };
    return createRider(profile, riderGeometry(profile), skin.material);
  }, [selectedCharacterId, isSnowboard, skin]);

  useEffect(
    () => () => {
      rider.mesh.geometry.dispose();
      rider.mesh.skeleton.dispose();
    },
    [rider],
  );

  useEffect(
    () => () => {
      skin.material.dispose();
    },
    [skin],
  );

  useFrame(({ clock }, dt) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const { cameraMode, phase, lighting } = useMontBlancStore.getState();
    const s = liveSkier;
    const intro = phase === 'intro';
    rider.mesh.visible = cameraMode !== 'pov' || intro || phase === 'finished';
    updateLighting(skin, lighting === 'aurora', lighting === 'summit' ? 0.72 : s.valleyShade);
    rider.pose(
      intro ? clock.elapsedTime : s.runTime,
      phase === 'paused' ? 0 : dt,
      s.carveAngle,
      intro ? 0.24 : Math.min(1.25, s.speed / 24),
      s.isTucking,
      s.isBraking,
      s.grabAmount,
      s.landingImpact,
      s.boostVisual,
      s.carveRate,
      s.leanRoll,
    );
  });

  return <primitive object={rider.mesh} />;
}
