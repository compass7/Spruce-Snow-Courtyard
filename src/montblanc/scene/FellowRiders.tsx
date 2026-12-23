import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { transitionRuntime } from '../../store/useAppModeStore';
import { liveSkier, useMontBlancStore } from '../store';
import { getFellowRiders, getTerrainHeight, getTerrainNormal, riderX, riderZ } from '../terrain';
import { alignToSlope, createRider } from './rider/rig';
import { riderGeometry, riderMaterial, updateLighting } from './rider/skin';
import { createSnowMarks } from './rider/snowMarks';

const normal = new THREE.Vector3();

function createField() {
  const skin = riderMaterial();
  const group = new THREE.Group();
  const marks = createSnowMarks();
  group.add(marks.root);
  const shapes = new Map<string, { near: THREE.BufferGeometry; far: THREE.BufferGeometry }>();
  const riders = getFellowRiders().map((spec) => {
    let geometry = shapes.get(spec.jacketColor);
    if (!geometry) {
      geometry = { near: riderGeometry(spec), far: riderGeometry(spec, true) };
      shapes.set(spec.jacketColor, geometry);
    }
    const rider = createRider(spec, geometry.far, skin.material);
    group.add(rider.mesh);
    return { ...rider, spec, geometry };
  });
  function dispose() {
    riders.forEach((r) => r.mesh.skeleton.dispose());
    shapes.forEach((g) => {
      g.near.dispose();
      g.far.dispose();
    });
    marks.dispose();
    skin.material.dispose();
  }
  return { group, riders, skin, marks, dispose };
}

export function FellowRiders() {
  const field = useMemo(createField, []);
  useEffect(() => field.dispose, [field]);

  useFrame(({ camera, size }, dt) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const { phase, lighting } = useMontBlancStore.getState();
    const { skin, marks, riders } = field;
    const t = liveSkier.runTime;
    updateLighting(skin, lighting === 'aurora', lighting === 'summit' ? 0.72 : liveSkier.valleyShade);
    marks.begin(lighting, size.height);
    if (!liveSkier.isAirborne && phase !== 'aerial') {
      const { x, y, z } = liveSkier;
      marks.contact(x, y, z, liveSkier.heading + liveSkier.boardYaw);
    }
    for (const rider of riders) {
      const { mesh, spec: r, geometry } = rider;
      const z = riderZ(r, t);
      const dz = camera.position.z - z;
      mesh.visible = dz > -18 && dz < 230;
      if (!mesh.visible) continue;
      const x = riderX(r, t, z);
      const y = getTerrainHeight(x, z);
      const dist = Math.hypot(x - camera.position.x, y - camera.position.y, dz);
      const near = dist < 32;
      mesh.geometry = near ? geometry.near : geometry.far;
      mesh.castShadow = near;
      // Follow the tangent of this skier's actual line, including bends of the course.
      const dx = riderX(r, t + 0.05, z - r.speedMs * 0.05) - riderX(r, t - 0.05, z + r.speedMs * 0.05);
      const turn = Math.sin(t * r.weaveFreq + r.phase);
      const heading = Math.atan2(-dx, r.speedMs * 0.1);
      const yaw = heading + (r.isSnowboard ? -0.44 + 0.35 * turn : 0);
      const edge = r.isSnowboard ? turn * (r.backpack ? 0.24 : 0.39) : 0;
      mesh.position.set(x, y + 0.011 + Math.abs(Math.sin(edge)) * 0.135, z);
      getTerrainNormal(x, z, normal);
      alignToSlope(mesh, normal, yaw, edge);
      rider.pose(t + r.phase, dt, turn, 0.58);
      if (near) {
        marks.contact(x, y, z, yaw);
        marks.trail(r, t, x, y, z, yaw, turn);
      }
    }
    marks.end();
  });
  return <primitive object={field.group} />;
}
