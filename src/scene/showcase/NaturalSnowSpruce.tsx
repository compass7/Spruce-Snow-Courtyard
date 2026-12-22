import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { transitionRuntime } from '../../store/useAppModeStore';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { getBarkTexture } from './courtyardTextures';
import { buildSpruce } from './heroSpruceGeometry';
import { canopyMaterials } from './heroSpruceMaterials';

function makeTrunk() {
  const trunk = new THREE.CylinderGeometry(0.022, 0.225, 9.76, 18, 32);
  const { position, uv } = trunk.attributes;
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) + 4.88;
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    const flute = 1 + (0.22 * Math.exp(-h * 2) + 0.042) * Math.sin(angle * 7 + 0.3 * h);
    position.setXYZ(
      i,
      position.getX(i) * flute + 0.035 * Math.sin(h * 1.4),
      h,
      position.getZ(i) * flute,
    );
    uv.setY(i, uv.getY(i) * 7);
  }
  trunk.computeVertexNormals();
  return trunk;
}

export function NaturalSnowSpruce({ position }: { position: [number, number, number] }) {
  const low = useWorldStore((s) => s.quality === 'low');
  const tree = useMemo(() => buildSpruce(low, 'natural'), [low]);
  const trunk = useMemo(makeTrunk, []);
  const bark = useMemo(getBarkTexture, []);
  const materials = useMemo(() => canopyMaterials(true), []);
  useEffect(
    () => () => {
      materials.uniforms.map.value.dispose();
    },
    [materials],
  );
  useEffect(
    () => () => {
      for (const geometry of [tree.wood, tree.needles, tree.powder, tree.cord, tree.bulbs])
        geometry.dispose();
    },
    [tree],
  );
  useFrame(({ clock }) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const u = materials.uniforms;
    u.time.value = clock.elapsedTime + 2.67;
    u.night.value = envRuntime.dayNight.nightFactor;
    u.dusk.value = Math.max(0, 1 - Math.abs(envRuntime.effectiveTime - 17.5) / 2.2);
    u.sun.value.copy(envRuntime.dayNight.lightDirection);
  });
  return (
    <group position={position}>
      <mesh geometry={trunk} castShadow receiveShadow>
        <meshStandardMaterial
          map={bark}
          bumpMap={bark}
          bumpScale={0.06}
          roughness={0.96}
          color={[2.15, 1.78, 1.49]}
        />
      </mesh>
      <mesh geometry={tree.wood}>
        <meshStandardMaterial color="#493629" />
      </mesh>
      <mesh geometry={tree.needles} material={materials.foliage} />
      <mesh geometry={tree.powder} material={materials.powder} castShadow />
    </group>
  );
}
