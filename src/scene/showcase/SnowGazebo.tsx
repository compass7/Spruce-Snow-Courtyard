import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { transitionRuntime } from '../../store/useAppModeStore';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { cedarMaterial } from './cedarMaterial';
import { gazeboFrame, gazeboSnow, join } from './gazeboGeometry';
import { gazeboCenter, postX, postZ } from './courtyardHeight';
import { GazeboFurniture, lanternX, tableY } from './GazeboFurniture';

function makeFestoon() {
  const wire: THREE.BufferGeometry[] = [],
    bulbs: THREE.BufferGeometry[] = [],
    sockets: THREE.BufferGeometry[] = [];
  const lights: THREE.Vector3[] = [];
  const tangents: number[] = [];
  function run(a: number, b: number, c: number, d: number, n: number, sag: number) {
    const at = (t: number) =>
      new THREE.Vector3(a + (c - a) * t, 2.554 - 4 * sag * t * (1 - t), b + (d - b) * t);
    const curve = new THREE.QuadraticBezierCurve3(
      at(0),
      at(0.5).add(new THREE.Vector3(0, -sag, 0)),
      at(1),
    );
    wire.push(new THREE.TubeGeometry(curve, 20, 0.009, 5));
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.5) / n);
      sockets.push(new THREE.CylinderGeometry(0.02, 0.018, 0.056, 7).translate(p.x, p.y - 0.024, p.z));
      tangents.push(...curve.getTangent((i + 0.5) / n).toArray());
      p.y -= 0.084;
      lights.push(p);
      bulbs.push(
        new THREE.SphereGeometry(a === c ? 0.028 : 0.034, 9, 7)
          .scale(1, 1.32, 1)
          .translate(p.x, p.y, p.z),
      );
    }
  }
  for (const s of [-1, 1]) {
    const z = s * (postZ + 0.135),
      x = s * (postX + 0.136);
    run(-postX, z, 0, z, 8, 0.179);
    run(0, z, postX, z, 8, 0.202);
    run(x, -postZ, x, postZ, 13, 0.233);
  }
  const halo = new THREE.BufferGeometry().setFromPoints(lights);
  halo.setAttribute('cableDirection', new THREE.Float32BufferAttribute(tangents, 3));
  return { wire: join([...wire, ...sockets]), bulbs: join(bulbs), halo };
}

export function SnowGazebo({ snow, onToggle }: { snow: THREE.Material; onToggle: () => void }) {
  const frame = useMemo(gazeboFrame, []);
  const roof = useMemo(gazeboSnow, []);
  const festoon = useMemo(makeFestoon, []);
  const light = useMemo(() => ({ value: 1 }), []);
  const wood = useMemo(() => cedarMaterial(light, 'gazebo'), [light]);
  const bulb = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const flame = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const fill = useRef<THREE.PointLight>(null),
    lantern = useRef<THREE.PointLight>(null);
  const halo = useRef<THREE.ShaderMaterial>(null);
  const haloUniforms = useMemo(() => ({ power: { value: 0 }, scale: { value: 0 } }), []);
  const viewport = useMemo(() => new THREE.Vector2(), []);
  useFrame(({ clock, gl, camera }) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const night = envRuntime.dayNight.nightFactor;
    const lit = useWorldStore.getState().cabinLit;
    const t = clock.elapsedTime;
    const flicker = 1 + 0.065 * Math.sin(t * 5.4) * Math.sin(t * 3.2);
    const power = lit ? 0.24 + 0.76 * night : 0;
    light.value = power;
    if (halo.current) {
      halo.current.visible = lit;
      halo.current.uniforms.power.value = power;
      halo.current.uniforms.scale.value =
        gl.getDrawingBufferSize(viewport).y * camera.projectionMatrix.elements[5] * 0.5;
    }
    bulb.color.setRGB(0.052 + power * 3.1, 0.044 + power * 1.88, 0.035 + power * 0.53);
    flame.color.setRGB(4.1, 2.29, 0.56).multiplyScalar(power * flicker);
    fill.current!.intensity = power * 13;
    lantern.current!.intensity = power * 0.86 * flicker;
  });
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta <= 5) {
      event.stopPropagation();
      onToggle();
    }
  };
  return (
    <group
      position={gazeboCenter}
      onClick={handleClick}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh geometry={frame.wood} material={wood} castShadow receiveShadow />
      <mesh geometry={frame.iron}>
        <meshStandardMaterial color="#433630" metalness={0.38} />
      </mesh>
      <mesh geometry={roof} material={snow} castShadow receiveShadow />
      <mesh geometry={festoon.wire}>
        <meshStandardMaterial color="#31241d" />
      </mesh>
      <mesh geometry={festoon.bulbs} material={bulb} />
      <points geometry={festoon.halo} raycast={() => {}}>
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          ref={halo}
          uniforms={haloUniforms}
          vertexShader={`
          attribute vec3 cableDirection;
          varying float visibility;
          uniform float scale;
          void main(){
            vec4 v=modelViewMatrix*vec4(position,1.);
            // Limit additive overlap when several bulbs line up along the viewing ray.
            float along = dot(normalize(mat3(modelViewMatrix)*cableDirection),normalize(v.xyz));
            visibility = 1. - .93*along*along;
            v.z+=.054;
            gl_PointSize=clamp(scale*.52/-v.z,6.,80.);
            gl_Position=projectionMatrix*v;
          }`}
          fragmentShader={`
          varying float visibility;
          uniform float power;
          void main(){
            float r=2.*length(gl_PointCoord-.5);
            gl_FragColor=vec4(1.,.51,.12,power*visibility*.83*exp(-3.88*r)*max(0.,1.-r));
            #include <colorspace_fragment>
          }`}
        />
      </points>
      <GazeboFurniture wood={wood} flame={flame} />
      <pointLight ref={fill} color="#ffdb98" position={[0, 2.29, 0.43]} distance={7.5} decay={1.78} />
      <pointLight
        ref={lantern}
        color="#ffc56d"
        position={[lanternX, tableY + 0.29, 0]}
        distance={2.6}
        decay={1.83}
      />
    </group>
  );
}
