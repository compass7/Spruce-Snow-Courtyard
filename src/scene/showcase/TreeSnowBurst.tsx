import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { transitionRuntime } from '../../store/useAppModeStore';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import {
  CLUMPS,
  MAX_BURSTS,
  MAX_FLAKES,
  groupSnowTips,
  releaseSnow,
  sampleSnow,
  type SnowBurst,
} from './treeSnowMotion';

const vertexShader = `
  attribute vec3 flake;
  uniform float scale;
  varying vec2 opacitySoftness;
  void main(){
    vec4 view=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*view;
    gl_PointSize=clamp(flake.x*scale/-view.z,1.7,52.);
    opacitySoftness=flake.yz;
  }
`;
const fragmentShader = `
  varying vec2 opacitySoftness;
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float r=length(q*vec2(1.13,1.));
    if(r>1.) discard;
    float alpha=1.-smoothstep(mix(.43,.01,opacitySoftness.y),1.,r);
    gl_FragColor=vec4(vec3(.70,.8,.96),alpha*opacitySoftness.x);
    #include <colorspace_fragment>
  }
`;

export function TreeSnowBurst({ sources, base }: { sources: THREE.Vector3[]; base: THREE.Vector3 }) {
  const bands = useMemo(() => groupSnowTips(sources), [sources]);
  const bursts = useRef<SnowBurst[]>([]);
  const clumps = useRef<THREE.InstancedMesh>(null);
  const flakes = useRef<THREE.Points>(null);
  const buffers = useMemo(() => {
    const positions = new THREE.BufferAttribute(new Float32Array(MAX_FLAKES * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    const style = new THREE.BufferAttribute(new Float32Array(MAX_FLAKES * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', positions);
    geo.setAttribute('flake', style);
    geo.setDrawRange(0, 0);
    return {
      geo,
      positions,
      style,
      dummy: new THREE.Object3D(),
      viewport: new THREE.Vector2(),
      uniforms: { scale: { value: 1 } },
    };
  }, []);
  useEffect(() => () => buffers.geo.dispose(), [buffers]);
  useEffect(
    () =>
      useWorldStore.subscribe((state, previous) => {
        if (
          state.treeShakeCount === previous.treeShakeCount ||
          transitionRuntime.activeScene !== 'showcase'
        )
          return;
        const queue = bursts.current;
        if (queue.length === MAX_BURSTS) queue.shift();
        queue.push(releaseSnow(bands, state.treeShakeCount * 7919, state.quality === 'low'));
      }),
    [bands],
  );

  useFrame(({ camera, gl }, delta) => {
    const chunks = clumps.current!,
      mist = flakes.current!;
    const queue = bursts.current;
    if (transitionRuntime.activeScene !== 'showcase') queue.length = 0;
    if (!queue.length) {
      chunks.visible = mist.visible = false;
      return;
    }
    const { positions, style, geo, dummy, viewport, uniforms } = buffers;
    uniforms.scale.value =
      gl.getDrawingBufferSize(viewport).y * camera.projectionMatrix.elements[5] * 0.5;
    let n = 0,
      m = 0;
    for (const burst of queue) {
      // Start at the branches even if the previous frame took a long time to render.
      burst.age += Math.min(delta, burst.age === 0 ? 0.045 : 0.15);
      for (const p of burst.particles) {
        const fade = sampleSnow(p, burst.age, base, dummy.position);
        if (fade <= 0) continue;
        const t = burst.age - p.delay;
        if (p.clump) {
          dummy.rotation.set(p.phase + t * 4, t * 2.5, p.phase - t * 3);
          dummy.scale.set(0.67, 0.46, 0.53).multiplyScalar(p.size * fade);
          dummy.updateMatrix();
          chunks.setMatrixAt(m++, dummy.matrix);
        } else {
          positions.setXYZ(n, dummy.position.x, dummy.position.y, dummy.position.z);
          style.setXYZ(
            n++,
            p.size * (p.powder ? 1 + t * 0.91 : 1),
            fade * (p.powder ? 0.38 : 0.86),
            p.powder ? 1 : 0,
          );
        }
      }
    }
    chunks.visible = m > 0;
    chunks.count = m;
    chunks.instanceMatrix.needsUpdate = true;
    (chunks.material as THREE.MeshStandardMaterial).emissiveIntensity =
      0.18 + 0.24 * envRuntime.dayNight.nightFactor;
    mist.visible = n > 0;
    geo.setDrawRange(0, n);
    positions.needsUpdate = style.needsUpdate = true;
    while (queue.length && queue[0].age > 3.1) queue.shift();
  });
  return (
    <>
      <instancedMesh
        ref={clumps}
        args={[undefined, undefined, MAX_BURSTS * CLUMPS]}
        visible={false}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#f5fbff" roughness={1} emissive="#dceaff" flatShading />
      </instancedMesh>
      <points ref={flakes} geometry={buffers.geo} visible={false} frustumCulled={false}>
        <shaderMaterial
          uniforms={buffers.uniforms}
          transparent
          depthWrite={false}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
        />
      </points>
    </>
  );
}
