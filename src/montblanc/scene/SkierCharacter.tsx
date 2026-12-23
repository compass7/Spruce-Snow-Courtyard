import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { liveSkier, useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';
import { iceBlue } from './rider/clothing';
import { createRider } from './rider/rig';
import { riderGeometry, riderMaterial, updateLighting } from './rider/skin';

export function SkierCharacter() {
  const { skin, rider } = useMemo(() => {
    const skin = riderMaterial();
    const rider = createRider(iceBlue, riderGeometry(iceBlue), skin.material);
    return { skin, rider };
  }, []);

  useEffect(
    () => () => {
      skin.material.dispose();
      rider.mesh.geometry.dispose();
      rider.mesh.skeleton.dispose();
    },
    [skin, rider],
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
      intro ? 0.28 : Math.min(1, s.speed / 26),
      s.isTucking,
      s.isBraking,
      s.grabAmount,
      s.landingImpact,
    );
  });

  return <primitive object={rider.mesh} />;
}
