import { useMemo } from 'react';
import * as THREE from 'three';
import { join } from './gazeboGeometry';

function lanternHousing() {
  const frame: THREE.BufferGeometry[] = [];
  for (const [r1, r2, h, y] of [
    [0.106, 0.145, 0.065, 0.033],
    [0.118, 0.089, 0.042, 0.084],
    [0.131, 0.123, 0.026, 0.334],
    [0.069, 0.15, 0.085, 0.389],
    [0.058, 0.059, 0.047, 0.443],
    [0.081, 0.081, 0.015, 0.47],
  ]) {
    frame.push(new THREE.CylinderGeometry(r1, r2, h, 16).translate(0, y, 0));
  }
  for (let j = 0; j < 4; j++) {
    const a = (j * Math.PI) / 2 + 0.55;
    frame.push(
      new THREE.CylinderGeometry(0.009, 0.011, 0.25, 6).translate(
        0.107 * Math.cos(a),
        0.21,
        0.107 * Math.sin(a),
      ),
    );
  }
  frame.push(new THREE.TorusGeometry(0.104, 0.01, 6, 24, Math.PI).translate(0, 0.447, 0));
  return join(frame);
}

export function CourtyardLantern({ flame }: { flame: THREE.Material }) {
  const frame = useMemo(lanternHousing, []);
  return (
    <>
      <mesh geometry={frame} castShadow>
        <meshStandardMaterial color="#986b43" roughness={0.34} metalness={0.48} />
      </mesh>
      <mesh position={[0, 0.21, 0]}>
        <cylinderGeometry args={[0.093, 0.084, 0.22, 16]} />
        <meshStandardMaterial
          color="#ffdea0"
          transparent
          opacity={0.22}
          roughness={0.14}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.194, 0]} material={flame}>
        <capsuleGeometry args={[0.052, 0.086, 4, 10]} />
      </mesh>
    </>
  );
}
