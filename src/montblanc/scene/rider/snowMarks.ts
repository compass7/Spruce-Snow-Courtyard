import * as THREE from 'three';
import { footX } from './surface';
import { getTerrainHeight, getTerrainNormal, riderX } from '../../terrain';
import type { FellowRiderSpec, LightingPreset } from '../../types';
import { alignToSlope } from './rig';

const limit = 24;
const segments = 18;
const grains = 62;

// Batch contact darkening, curved tracks and powder for all nearby riders in three draws.
export function createSnowMarks() {
  const root = new THREE.Group();
  const plane = new THREE.PlaneGeometry(0.68, 1.96).rotateX(-Math.PI / 2);
  const shadow = new THREE.InstancedMesh(
    plane,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 vUv;
      void main(){
        vec2 p = abs(vUv-.5)*2.;
        float f = (1.-smoothstep(.03,1.,p.x))*(1.-smoothstep(.48,1.,p.y));
        gl_FragColor = vec4(.046,.036,.092,.59*f);
        #include <colorspace_fragment>
      }`,
    }),
    limit + 1,
  );
  const normal = new THREE.Vector3();
  const dummy = new THREE.Object3D();

  const tracks = new THREE.BufferGeometry();
  const strips = limit * 2;
  const pos = new THREE.BufferAttribute(new Float32Array(strips * segments * 2 * 3), 3);
  const uv = new Float32Array(strips * segments * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i < strips * segments; i++) {
    const k = i % segments,
      v = i * 2;
    uv.set([0, k / (segments - 1), 1, k / (segments - 1)], i * 4);
    if (k) idx.push(v - 2, v - 1, v, v, v - 1, v + 1);
  }
  tracks.setAttribute('position', pos);
  tracks.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  tracks.setIndex(idx);
  const lines = new THREE.Mesh(
    tracks,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 vUv;
      void main(){
        float d = abs(vUv.x - .5)*2.;
        float f = (1.-smoothstep(.48,1.,d))*(1.-smoothstep(.3,1.,vUv.y));
        gl_FragColor=vec4(mix(vec3(.12,.13,.25),vec3(.98,.88,.8),smoothstep(.28,.65,d)),.3*f);
        #include <colorspace_fragment>
      }`,
    }),
  );
  const particles = new THREE.BufferGeometry();
  const dust = new THREE.BufferAttribute(new Float32Array(limit * grains * 3), 3);
  particles.setAttribute('position', dust);
  const powder = new THREE.Points(
    particles,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { height: { value: 720 }, tint: { value: new THREE.Color() } },
      vertexShader: `
      uniform float height;
      varying float amount;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        bool crystal = gl_VertexID % 2 == 0;
        amount = crystal ? .83 : .135;
        gl_PointSize=clamp((crystal ? .02 : .34)*height/max(.5,-mv.z),1.,65.);
      }`,
      fragmentShader: `
      varying float amount;
      uniform vec3 tint;
      void main(){
        float mask=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(tint,mask*amount);
        #include <colorspace_fragment>
      }`,
    }),
  );
  for (const obj of [shadow, lines, powder]) {
    obj.frustumCulled = false;
    root.add(obj);
  }
  let count = 0;
  let strip = 0;

  function begin(mode: LightingPreset, height: number) {
    powder.material.uniforms.tint.value.set(
      mode === 'aurora' ? '#92b2ef' : mode === 'summit' ? '#ffffff' : '#fff0de',
    );
    powder.material.uniforms.height.value = height;
    shadow.count = 0;
    count = strip = 0;
  }

  function contact(x: number, y: number, z: number, yaw: number) {
    dummy.position.set(x, y + 0.045, z);
    alignToSlope(dummy, getTerrainNormal(x, z, normal), yaw, 0);
    dummy.updateMatrix();
    shadow.setMatrixAt(shadow.count++, dummy.matrix);
  }

  function trail(
    r: FellowRiderSpec,
    time: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    turn: number,
  ) {
    const tracksPerRider = r.isSnowboard ? 1 : 2;
    const width = r.isSnowboard ? 0.147 : 0.069;
    for (let i = 0; i < segments; i++) {
      const back = i * 0.51;
      const wx = riderX(r, time - back / r.speedMs, z + back);
      const wy = getTerrainHeight(wx, z + back) + 0.045;
      for (let j = 0; j < tracksPerRider; j++) {
        const v = ((strip + j) * segments + i) * 2;
        const center = wx + (r.isSnowboard ? 0 : (j * 2 - 1) * footX);
        pos.setXYZ(v, center - width, wy, z + back);
        pos.setXYZ(v + 1, center + width, wy, z + back);
      }
    }
    strip += tracksPerRider;
    for (let i = 0; i < grains; i++) {
      const age = (time * 2.45 + i * 0.61803) % 1;
      const spread = age * (0.4 + Math.abs(turn) * 0.71);
      const kick = spread * (turn * 0.76 + 0.47 * Math.sin(i * 7.2));
      const tail = 0.51 + age * 1.45;
      dust.setXYZ(
        count * grains + i,
        x + Math.sin(yaw) * tail + kick,
        y + 0.08 + tail * 0.18 + spread * (1 - age) * (1.1 + Math.cos(i * 15)),
        z + Math.cos(yaw) * tail,
      );
    }
    count++;
  }

  function end() {
    shadow.instanceMatrix.needsUpdate = true;
    pos.needsUpdate = dust.needsUpdate = true;
    tracks.setDrawRange(0, strip * (segments - 1) * 6);
    particles.setDrawRange(0, count * grains);
  }
  function dispose() {
    shadow.dispose();
    for (const mesh of [shadow, lines, powder]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return { root, begin, contact, trail, end, dispose };
}
