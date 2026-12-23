import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useCursor } from '@react-three/drei';
import * as THREE from 'three';
import { soundManager } from '../../audio/SoundManager';
import { transitionRuntime, useAppModeStore } from '../../store/useAppModeStore';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { damp } from '../../utils/math';
import { TreeSnowBurst } from './TreeSnowBurst';
import { treeBase } from './courtyardHeight';
import { getBarkTexture } from './courtyardTextures';
import { buildSpruce } from './heroSpruceGeometry';
import { spruceMaterials } from './heroSpruceMaterials';
import { makeGifts, makeStar } from './spruceDecor';

const { x, y, z } = treeBase;
const drawingSize = new THREE.Vector2();

export function HeroChristmasSpruce() {
  const low = useWorldStore((s) => s.quality === 'low');
  const tree = useMemo(() => buildSpruce(low), [low]);
  const materials = useMemo(spruceMaterials, []);
  const gifts = useMemo(() => makeGifts(x, y, z), []);
  const star = useMemo(makeStar, []);
  const bark = useMemo(getBarkTexture, []);
  const balls = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  const hooks = useRef<THREE.InstancedMesh>(null);
  const top = useRef<THREE.Group>(null);
  const halo = useRef<THREE.SpriteMaterial>(null);
  const starRim = useRef<THREE.MeshBasicMaterial>(null);
  const groundLight = useRef<THREE.PointLight>(null);
  const treeLitFactor = useRef(1);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const ballRadii = useMemo(() => tree.balls.map((b) => Math.hypot(b.pos.x, b.pos.z)), [tree]);
  const ballUpdateAccum = useRef(1);
  const [hover, setHover] = useState(false);
  const inCourtyard = useAppModeStore((s) => s.activeScene === 'showcase');
  useCursor(hover && inCourtyard);

  useEffect(
    () => () => {
      materials.uniforms.map.value.dispose();
      star.halo.dispose();
    },
    [materials, star],
  );
  useEffect(
    () => () => {
      for (const g of [tree.wood, tree.powder, tree.needles, tree.cord, tree.bulbs]) g.dispose();
    },
    [tree],
  );
  useLayoutEffect(() => {
    tree.balls.forEach((b, i) => {
      balls.current!.setColorAt(i, new THREE.Color(b.gold ? '#e49a35' : i % 2 ? '#b3081d' : '#89071b'));
    });
    balls.current!.instanceColor!.needsUpdate = true;
  }, [tree]);

  useFrame(({ gl, camera, clock }, rawDt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime,
      night = envRuntime.dayNight.nightFactor,
      shake = envRuntime.treeShakeTimer;
    const world = useWorldStore.getState();
    const mode = world.treeLightMode;
    treeLitFactor.current = damp(treeLitFactor.current, world.treeLit ? 1 : 0, 5.0, dt);
    const litF = treeLitFactor.current;
    const u = materials.uniforms;
    u.time.value = t;
    u.shake.value = shake;
    u.night.value = night;
    u.dusk.value = Math.max(0, 1 - Math.abs(envRuntime.effectiveTime - 17.5) / 2.2);
    u.mode.value = mode === 'warm' ? 0 : mode === 'twinkle' ? 1 : 2;
    u.lit.value = litF;
    u.sun.value.copy(envRuntime.dayNight.lightDirection);
    u.scale.value = gl.getDrawingBufferSize(drawingSize).y * camera.projectionMatrix.elements[5] * 0.5;
    top.current!.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
    top.current!.rotation.z = 0.017 * Math.sin(0.8 * t) + 0.055 * shake * Math.sin(shake * 24);
    halo.current!.opacity = (0.12 + 0.52 * night) * (0.93 + 0.07 * Math.sin(t * 2)) * litF;
    if (starRim.current) {
      starRim.current.color.setRGB(
        0.72 + (2.65 - 0.72) * litF,
        0.54 + (1.63 - 0.54) * litF,
        0.22 + (0.46 - 0.22) * litF,
      );
    }
    groundLight.current!.intensity = (0.16 + night * 2.45) * litF;

    // Update ornaments at full frame rate during active shake, and at 30Hz during gentle idle breeze
    ballUpdateAccum.current += Math.min(rawDt, 0.05);
    if (shake > 0.001 || ballUpdateAccum.current >= 0.032) {
      ballUpdateAccum.current = 0;
      const ballsMesh = balls.current!;
      const capsMesh = caps.current!;
      const hooksMesh = hooks.current!;
      for (let i = 0; i < tree.balls.length; i++) {
        const { pos, size } = tree.balls[i];
        const swing = 0.04 * Math.sin(t * 1.5 + i) + 0.31 * shake * Math.sin(shake * 20 + i * 0.2);
        const len = 0.104 + size * 0.64;
        // Apply the same branch-tip motion to the whole pendant, including its cap.
        const wobble = shake > 0.001 ? Math.sin(25 * shake - pos.y * 0.7) * shake : 0;
        const breeze = Math.sin(t * 1.1 + pos.y * 1.8 + pos.x) * 0.009;
        dummy.position.copy(pos);
        dummy.position.y += ballRadii[i] * (breeze + 0.065 * wobble);
        dummy.position.x += 0.0016 * pos.y * pos.y * (breeze * 1.7 + 0.82 * wobble);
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
    <group position={treeBase}>
      <mesh position={[0, 4.05, 0]} castShadow>
        <cylinderGeometry args={[0.023, 0.2, 8.45, 12]} />
        <meshStandardMaterial map={bark} />
      </mesh>
      <mesh geometry={tree.wood}>
        <meshStandardMaterial color="#48342a" />
      </mesh>
      <mesh geometry={tree.needles} material={materials.foliage} />
      <mesh geometry={tree.powder} material={materials.powder} castShadow />
      <lineSegments geometry={tree.cord} material={materials.cord} />
      <points geometry={tree.bulbs} material={materials.bulbs} />
      <instancedMesh
        ref={balls}
        args={[undefined, materials.glass, tree.balls.length]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 18, 12]} />
      </instancedMesh>
      {[caps, hooks].map((ref, i) => (
        <instancedMesh
          key={i}
          ref={ref}
          args={[undefined, undefined, tree.balls.length]}
          frustumCulled={false}
        >
          <cylinderGeometry args={[0.85, 1, 1, 8]} />
          <meshStandardMaterial color="#fec669" emissive="#7f4713" roughness={0.36} />
        </instancedMesh>
      ))}
      <group ref={top} position={[0, 8.46, 0]}>
        <mesh geometry={star.facets}>
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh geometry={star.rim}>
          <meshBasicMaterial ref={starRim} color={[2.65, 1.63, 0.46]} toneMapped={false} />
        </mesh>
        <sprite scale={1.38} position={[0, 0, 0.11]}>
          <spriteMaterial
            ref={halo}
            map={star.halo}
            depthWrite={false}
            transparent
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      </group>
      <mesh geometry={gifts} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.63} />
      </mesh>
      <pointLight
        ref={groundLight}
        position={[-0.27, 1.62, 2.98]}
        color="#ffba63"
        distance={4.8}
        decay={1.55}
      />
      <TreeSnowBurst sources={tree.looseSnow} base={treeBase} />
      {/* One simple picking surface keeps pointer motion independent of needle count. */}
      <mesh
        position={[0, 4.49, 0]}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          if (e.delta > 5) return;
          e.stopPropagation();
          const state = useWorldStore.getState();
          state.cycleTreeLightMode();
          state.triggerTreeShake();
          soundManager.playChime();
        }}
      >
        <cylinderGeometry args={[0.13, 2.97, 8.5, 16]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}
