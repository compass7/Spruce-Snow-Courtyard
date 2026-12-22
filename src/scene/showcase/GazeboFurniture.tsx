import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { transitionRuntime } from '../../store/useAppModeStore';
import { CourtyardLantern } from './CourtyardLantern';
import { deckY, join, Timber, type XYZ } from './gazeboGeometry';

export const tableY = deckY + 0.827;
export const lanternX = -0.92;

function makeFurniture() {
  const timber = new Timber();
  for (let i = -2; i <= 2; i++)
    timber.board([2.56, 0.092, 0.179], [0, tableY - 0.046, i * 0.186], [0, 0, 0], 1.22);
  for (const x of [-0.91, 0.91]) {
    for (const s of [-1, 1]) {
      timber.brace([x, deckY, s * 0.384], [x, tableY - 0.065, s * 0.221], 0.126);
    }
    timber.board([0.165, 0.112, 0.89], [x, tableY - 0.14, 0]);
    timber.board([0.123, 0.095, 0.81], [x, deckY + 0.205, 0]);
  }
  timber.board([2.15, 0.12, 0.113], [0, deckY + 0.3, 0]);
  for (const sign of [-1, 1]) {
    const z = sign * 0.965;
    for (const s of [-1, 1]) {
      timber.board([2.57, 0.084, 0.193], [0, deckY + 0.45, z + s * 0.102], [0, 0, 0], 1.09);
      const x = s * 1.01;
      timber.board([0.14, 0.43, 0.31], [x, deckY + 0.205, z]);
      timber.board([0.146, 0.084, 0.494], [x, deckY + 0.06, z]);
      timber.brace([x, deckY + 0.255, z + sign * 0.18], [x, deckY + 0.958, z + sign * 0.307], 0.092);
    }
    timber.board([2.21, 0.094, 0.097], [0, deckY + 0.224, z]);
    for (const h of [0.658, 0.854]) {
      timber.board(
        [2.62, 0.164, 0.07],
        [0, deckY + h, z + sign * (0.052 + 0.18 * h)],
        [sign * 0.177, 0, 0],
        1.14,
      );
    }
  }
  return timber.finish();
}

const mugs: XYZ[] = [
  [0.29, tableY, 0.11],
  [0.995, tableY, -0.025],
];
function makeMugs() {
  const pieces: THREE.BufferGeometry[] = [];
  mugs.forEach(([x, y, z], i) => {
    const profile = [
      [0, 0],
      [0.065, 0],
      [0.073, 0.148],
      [0.07, 0.155],
      [0.062, 0.15],
      [0.061, 0.112],
      [0, 0.11],
    ];
    pieces.push(
      new THREE.LatheGeometry(
        profile.map(([r, h]) => new THREE.Vector2(r, h)),
        20,
      ).translate(x, y, z),
    );
    pieces.push(
      new THREE.TorusGeometry(0.047, 0.011, 6, 18).translate(x + (i ? 1 : -1) * 0.079, y + 0.082, z),
    );
  });
  return join(pieces);
}

function Steam() {
  const ref = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  const points = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        mugs.flatMap(([x, y, z]) => Array.from({ length: 15 }, () => [x, y + 0.159, z]).flat()),
        3,
      ),
    );
    return geom;
  }, []);
  useFrame(({ clock }) => {
    if (transitionRuntime.activeScene === 'showcase' && ref.current)
      ref.current.uniforms.time.value = clock.elapsedTime;
  });
  return (
    <points geometry={points} raycast={() => {}} frustumCulled={false}>
      <shaderMaterial
        ref={ref}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`
      uniform float time;
      varying float fade;
      void main(){
        float i=float(gl_VertexID);
        float a=fract(i/15.+time*.52+step(15.,i)*.33);
        vec3 p=position;
        p.y+=a*.51;
        p.x+=a*(.07*sin(7.*a+time*2.+p.z*12.)+.062);
        p.z+=a*.048*cos(8.*a+time);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((56.+160.*a)/-view.z,2.,56.);
        fade=sin(3.14159*a)*(1.-a);
      }`}
        fragmentShader={`
      varying float fade;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.87,.85,.8,.135*fade*(1.-smoothstep(.0,.5,d)));
        #include <colorspace_fragment>
      }`}
      />
    </points>
  );
}

export function GazeboFurniture({ wood, flame }: { wood: THREE.Material; flame: THREE.Material }) {
  const furniture = useMemo(makeFurniture, []);
  const cups = useMemo(makeMugs, []);
  return (
    <>
      <mesh geometry={furniture} material={wood} castShadow receiveShadow />
      <group position={[lanternX, tableY, 0]}>
        <CourtyardLantern flame={flame} />
      </group>
      <mesh geometry={cups} castShadow>
        <meshStandardMaterial color="#e4d6bb" roughness={0.32} />
      </mesh>
      {mugs.map(([x, y, z], i) => (
        <mesh key={i} position={[x, y + 0.14, z]}>
          <cylinderGeometry args={[0.061, 0.061, 0.01, 16]} />
          <meshStandardMaterial color="#361805" roughness={0.24} />
        </mesh>
      ))}
      <Steam />
    </>
  );
}
