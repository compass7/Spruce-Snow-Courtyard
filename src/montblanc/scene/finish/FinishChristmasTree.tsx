import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildSpruce } from '../../../scene/showcase/heroSpruceGeometry';
import { spruceMaterials } from '../../../scene/showcase/heroSpruceMaterials';
import { makeStar } from '../../../scene/showcase/spruceDecor';
import { getBarkTexture, getDirectionalWoodTextures } from '../../../scene/showcase/courtyardTextures';
import { getTerrainHeight } from '../../terrain';
import { LIGHTING_PRESETS } from '../../types';
import { liveSkier, useMontBlancStore } from '../../store';
import { useWorldStore } from '../../../store/useWorldStore';
import { transitionRuntime } from '../../../store/useAppModeStore';
import { PlazaFrame, plazaGroundedWorld, plazaToWorld } from './finishLayout';

const drawingSize = new THREE.Vector2();
const _sunVec = new THREE.Vector3();

/**
 * Builds the snow-dusted wrapped gift boxes tucked casually around the Christmas tree base,
 * matching Snow Courtyard's cream / crimson / kraft palette and individually grounded on slope terrain.
 */
function buildFinishGifts(wx: number, wy: number, wz: number, scale: number) {
  const parts: THREE.BufferGeometry[] = [];
  const cream = '#fff1d4';
  const red = '#ab1423';
  const gold = '#edb451';

  function gift(
    dx: number,
    dz: number,
    w: number,
    h: number,
    angle: number,
    paper: string,
    ribbon: string,
  ) {
    const worldX = wx + dx * scale;
    const worldZ = wz + dz * scale;
    const ground = (getTerrainHeight(worldX, worldZ) - wy) / scale - 0.05;

    function add(g: THREE.BufferGeometry, color: string) {
      const geo = g.index ? g.toNonIndexed() : g;
      const tint = new THREE.Color(color);
      const c = new Float32Array(geo.getAttribute('position').count * 3);
      for (let i = 0; i < c.length; i += 3) tint.toArray(c, i);
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      geo.rotateY(angle).translate(dx, ground, dz);
      parts.push(geo);
    }

    add(new RoundedBoxGeometry(w, h, w * 0.86, 1, 0.015).translate(0, h / 2, 0), paper);
    add(new RoundedBoxGeometry(w * 1.04, 0.072, w * 0.9, 1, 0.012).translate(0, h - 0.035, 0), paper);
    for (const cross of [true, false]) {
      add(
        new THREE.BoxGeometry(
          cross ? w * 1.05 : w * 0.16,
          h + 0.014,
          cross ? w * 0.16 : w * 0.91,
        ).translate(0, h / 2, 0),
        ribbon,
      );
    }
    for (const sign of [-1, 1]) {
      add(
        new THREE.TorusGeometry(w * 0.15, 0.016, 5, 16)
          .scale(1, 0.47, 1)
          .rotateZ(sign * 0.59)
          .translate(sign * w * 0.126, h + 0.057, 0),
        ribbon,
      );
      add(
        new THREE.SphereGeometry(1, 10, 6)
          .scale(w * 0.23, 0.025, w * 0.15)
          .translate(sign * w * 0.24, h, sign * w * 0.22),
        '#f1f6ff',
      );
    }
  }

  gift(-1.45, 1.88, 0.56, 0.44, 0.32, cream, red);
  gift(-0.92, 2.08, 0.42, 0.31, -0.18, red, gold);
  gift(0.18, 2.22, 0.5, 0.36, 0.24, '#ae2526', cream);
  gift(0.84, 2.0, 0.58, 0.48, -0.26, cream, red);
  gift(1.42, 1.56, 0.44, 0.34, 0.46, '#b68753', red);
  gift(-1.82, 1.25, 0.46, 0.38, -0.4, red, gold);

  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * Finish Station Hero Christmas Spruce — directly shares Snow Courtyard's signature
 * procedural Nordic spruce needles, sculpted drooping snow cushions, warm amber fairy lights,
 * classic red & gold glass baubles, faceted golden star topper, and snow-dusted gift cluster,
 * paired with a casual weathered wooden bench beside the tree.
 */
export function FinishChristmasTree({ frame }: { frame: PlazaFrame }) {
  const low = useWorldStore((s) => s.quality === 'low');
  const treeScale = 1.22;

  const treePos = useMemo(() => plazaGroundedWorld(frame, -10.8, -15.5, 2.2, 0.14), [frame]);
  const benchPos = useMemo(() => plazaToWorld(frame, -5.8, -14.2, -0.04), [frame]);

  const tree = useMemo(() => buildSpruce(low), [low]);
  const materials = useMemo(spruceMaterials, []);
  const star = useMemo(makeStar, []);
  const bark = useMemo(getBarkTexture, []);
  const wood = useMemo(() => getDirectionalWoodTextures('vertical'), []);
  const gifts = useMemo(
    () => buildFinishGifts(treePos[0], treePos[1], treePos[2], treeScale),
    [treePos],
  );

  const ballsRef = useRef<THREE.InstancedMesh>(null);
  const capsRef = useRef<THREE.InstancedMesh>(null);
  const hooksRef = useRef<THREE.InstancedMesh>(null);
  const topRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.SpriteMaterial>(null);
  const starRimRef = useRef<THREE.MeshBasicMaterial>(null);
  const groundLightRef = useRef<THREE.PointLight>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const ballRadii = useMemo(() => tree.balls.map((b) => Math.hypot(b.pos.x, b.pos.z)), [tree]);
  const ballAccum = useRef(1);

  useEffect(
    () => () => {
      materials.uniforms.map.value.dispose();
      star.halo.dispose();
      star.facets.dispose();
      star.rim.dispose();
      gifts.dispose();
    },
    [materials, star, gifts],
  );

  useEffect(
    () => () => {
      for (const g of [tree.wood, tree.powder, tree.needles, tree.cord, tree.bulbs]) g.dispose();
    },
    [tree],
  );

  useLayoutEffect(() => {
    if (!ballsRef.current) return;
    tree.balls.forEach((b, i) => {
      ballsRef.current!.setColorAt(
        i,
        new THREE.Color(b.gold ? '#e49a35' : i % 2 ? '#b3081d' : '#89071b'),
      );
    });
    if (ballsRef.current.instanceColor) {
      ballsRef.current.instanceColor.needsUpdate = true;
    }

    // Initial placement of ornaments so they appear properly even before approaching closely
    const ballsMesh = ballsRef.current;
    const capsMesh = capsRef.current!;
    const hooksMesh = hooksRef.current!;
    for (let i = 0; i < tree.balls.length; i++) {
      const { pos, size } = tree.balls[i];
      const len = 0.104 + size * 0.64;
      dummy.position.copy(pos);
      dummy.rotation.set(0, 0, 0);
      dummy.translateY(-len * 0.5);
      dummy.scale.set(0.006, len, 0.006);
      dummy.updateMatrix();
      hooksMesh.setMatrixAt(i, dummy.matrix);
      dummy.translateY(-len * 0.5);
      dummy.scale.set(size * 0.27, 0.047, size * 0.27);
      dummy.updateMatrix();
      capsMesh.setMatrixAt(i, dummy.matrix);
      dummy.translateY(-size);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      ballsMesh.setMatrixAt(i, dummy.matrix);
    }
    ballsMesh.instanceMatrix.needsUpdate = true;
    capsMesh.instanceMatrix.needsUpdate = true;
    hooksMesh.instanceMatrix.needsUpdate = true;
  }, [tree, dummy]);

  useFrame(({ gl, camera, clock }, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    const store = useMontBlancStore.getState();
    const isAerialNear = store.phase === 'aerial' && store.aerialFocusZ < -2200;
    if (!isAerialNear && liveSkier.z > -2260) return;

    const lightingKey = store.lighting;
    const preset = LIGHTING_PRESETS[lightingKey];
    const t = clock.elapsedTime;

    // Adapt Snow Courtyard tree shader cleanly to the 3 ski presets
    const night = lightingKey === 'aurora' ? 0.96 : lightingKey === 'alpenglow' ? 0.62 : 0.1;
    const dusk = lightingKey === 'alpenglow' ? 0.85 : 0.0;
    const litF = lightingKey === 'summit' ? 0.52 : 1.0;

    const u = materials.uniforms;
    u.time.value = t;
    u.shake.value = 0;
    u.night.value = night;
    u.dusk.value = dusk;
    u.mode.value = 0; // Classic warm golden-amber fairy lights matching Snow Courtyard
    u.lit.value = litF;
    _sunVec.set(...preset.sunDirection).normalize();
    u.sun.value.copy(_sunVec);
    u.scale.value =
      gl.getDrawingBufferSize(drawingSize).y * camera.projectionMatrix.elements[5] * 0.5;

    if (topRef.current) {
      topRef.current.rotation.y = Math.atan2(
        camera.position.x - treePos[0],
        camera.position.z - treePos[2],
      );
      topRef.current.rotation.z = 0.015 * Math.sin(0.8 * t);
    }
    if (haloRef.current) {
      haloRef.current.opacity =
        (0.14 + 0.54 * night) * (0.93 + 0.07 * Math.sin(t * 2)) * litF;
    }
    if (starRimRef.current) {
      starRimRef.current.color.setRGB(
        0.72 + (2.65 - 0.72) * litF,
        0.54 + (1.63 - 0.54) * litF,
        0.22 + (0.46 - 0.22) * litF,
      );
    }
    if (groundLightRef.current) {
      groundLightRef.current.intensity = (0.35 + night * 2.4) * litF;
    }

    // Gentle idle breeze on ornaments at ~20Hz only when close to the finish clearing
    ballAccum.current += Math.min(rawDt, 0.05);
    if (ballAccum.current >= 0.05 && ballsRef.current && capsRef.current && hooksRef.current) {
      ballAccum.current = 0;
      const ballsMesh = ballsRef.current;
      const capsMesh = capsRef.current;
      const hooksMesh = hooksRef.current;
      for (let i = 0; i < tree.balls.length; i++) {
        const { pos, size } = tree.balls[i];
        const swing = 0.035 * Math.sin(t * 1.4 + i);
        const len = 0.104 + size * 0.64;
        const breeze = Math.sin(t * 1.1 + pos.y * 1.8 + pos.x) * 0.009;
        dummy.position.copy(pos);
        dummy.position.y += ballRadii[i] * breeze;
        dummy.position.x += 0.0016 * pos.y * pos.y * (breeze * 1.7);
        dummy.rotation.set(0, 0, swing);
        dummy.translateY(-len * 0.5);
        dummy.scale.set(0.006, len, 0.006);
        dummy.updateMatrix();
        hooksMesh.setMatrixAt(i, dummy.matrix);
        dummy.translateY(-len * 0.5);
        dummy.scale.set(size * 0.27, 0.047, size * 0.27);
        dummy.updateMatrix();
        capsMesh.setMatrixAt(i, dummy.matrix);
        dummy.translateY(-size);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        ballsMesh.setMatrixAt(i, dummy.matrix);
      }
      ballsMesh.instanceMatrix.needsUpdate = true;
      capsMesh.instanceMatrix.needsUpdate = true;
      hooksMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Hero Christmas Spruce (Snow Courtyard style) */}
      <group position={treePos} scale={treeScale}>
        <mesh position={[0, 4.05, 0]} castShadow>
          <cylinderGeometry args={[0.023, 0.2, 8.45, 10]} />
          <meshStandardMaterial map={bark} roughness={0.9} />
        </mesh>
        <mesh geometry={tree.wood}>
          <meshStandardMaterial color="#48342a" roughness={0.88} />
        </mesh>
        <mesh geometry={tree.needles} material={materials.foliage} />
        <mesh geometry={tree.powder} material={materials.powder} castShadow />
        <lineSegments geometry={tree.cord} material={materials.cord} />
        <points geometry={tree.bulbs} material={materials.bulbs} />
        <instancedMesh
          ref={ballsRef}
          args={[undefined, materials.glass, tree.balls.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 14, 10]} />
        </instancedMesh>
        {[capsRef, hooksRef].map((ref, i) => (
          <instancedMesh
            key={i}
            ref={ref}
            args={[undefined, undefined, tree.balls.length]}
            frustumCulled={false}
          >
            <cylinderGeometry args={[0.85, 1, 1, 6]} />
            <meshStandardMaterial color="#fec669" emissive="#7f4713" roughness={0.36} />
          </instancedMesh>
        ))}

        {/* Faceted Warm Golden Star Topper */}
        <group ref={topRef} position={[0, 8.46, 0]}>
          <mesh geometry={star.facets}>
            <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh geometry={star.rim}>
            <meshBasicMaterial ref={starRimRef} color={[2.65, 1.63, 0.46]} toneMapped={false} />
          </mesh>
          <sprite scale={1.45} position={[0, 0, 0.11]}>
            <spriteMaterial
              ref={haloRef}
              map={star.halo}
              depthWrite={false}
              transparent
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </group>

        {/* Snow-Dusted Gift Boxes around Base */}
        <mesh geometry={gifts} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.65} />
        </mesh>

        {/* Warm Amber Tree Pool Light */}
        <pointLight
          ref={groundLightRef}
          position={[0.4, 2.2, 2.8]}
          color="#ffba63"
          intensity={1.8}
          distance={16}
          decay={1.55}
        />
      </group>

      {/* Casual Snow-Dusted Wooden Bench beside the Christmas Tree */}
      <group position={benchPos} rotation={[0, frame.yaw + 0.36, 0]}>
        {/* Legs */}
        {[-0.86, 0.86].map((lx) => (
          <group key={lx} position={[lx, 0, 0]}>
            <mesh position={[0, 0.24, 0.2]} castShadow>
              <boxGeometry args={[0.1, 0.56, 0.1]} />
              <meshStandardMaterial color="#4c3525" roughness={0.86} />
            </mesh>
            <mesh position={[0, 0.48, -0.22]} castShadow>
              <boxGeometry args={[0.1, 1.04, 0.1]} />
              <meshStandardMaterial color="#4c3525" roughness={0.86} />
            </mesh>
            <mesh position={[0, 0.44, 0]} castShadow>
              <boxGeometry args={[0.09, 0.08, 0.52]} />
              <meshStandardMaterial color="#4c3525" roughness={0.86} />
            </mesh>
          </group>
        ))}
        {/* Seat Slats */}
        {[-0.12, 0.12].map((sz, i) => (
          <mesh key={i} position={[0, 0.52, sz]} castShadow receiveShadow>
            <boxGeometry args={[2.15, 0.075, 0.2]} />
            <meshStandardMaterial
              map={wood.map}
              color="#7a5338"
              roughness={0.8}
            />
          </mesh>
        ))}
        {/* Backrest Slats */}
        {[0.76, 0.94].map((by, i) => (
          <mesh key={i} position={[0, by, -0.21]} rotation={[-0.12, 0, 0]} castShadow>
            <boxGeometry args={[2.15, 0.13, 0.06]} />
            <meshStandardMaterial
              map={wood.map}
              color="#7a5338"
              roughness={0.8}
            />
          </mesh>
        ))}
        {/* Light Snow Lip on Backrest Top */}
        <mesh position={[0, 1.03, -0.22]}>
          <boxGeometry args={[2.1, 0.06, 0.1]} />
          <meshStandardMaterial color="#edf4fc" roughness={0.92} />
        </mesh>
      </group>
    </group>
  );
}
