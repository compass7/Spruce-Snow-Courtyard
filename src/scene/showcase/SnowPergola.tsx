import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { cedarMaterial } from './cedarMaterial';
import { pergolaCenter } from './courtyardHeight';
import { buildPergola } from './pergolaGeometry';

export function SnowPergola({ snow }: { snow: THREE.Material }) {
  const parts = useMemo(buildPergola, []);
  const light = useMemo(() => ({ value: 0 }), []);
  const wood = useMemo(() => cedarMaterial(light, 'pergola'), [light]);
  useFrame(() => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    light.value = useWorldStore.getState().cabinLit ? 0.24 + 0.76 * envRuntime.dayNight.nightFactor : 0;
  });
  return (
    <group position={pergolaCenter}>
      <mesh geometry={parts.wood} material={wood} castShadow receiveShadow />
      <mesh geometry={parts.metal}>
        <meshStandardMaterial color="#423530" roughness={0.55} metalness={0.51} />
      </mesh>
      <mesh geometry={parts.snow} material={snow} castShadow receiveShadow />
    </group>
  );
}
