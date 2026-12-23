import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getDirectionalWoodTextures } from '../../../scene/showcase/courtyardTextures';
import { liveSkier, useMontBlancStore } from '../../store';
import { transitionRuntime } from '../../../store/useAppModeStore';
import { createWoodSignTexture, PlazaFrame, plazaGroundedWorld, plazaToWorld } from './finishLayout';
import { WoodenSkiRack } from './FinishArchAndProps';

/** Small round rustic outdoor wooden table with optional hot mugs. */
function RoundTimberTable({
  position,
  woodMap,
  hasMugs = true,
}: {
  position: [number, number, number];
  woodMap: THREE.Texture;
  hasMugs?: boolean;
}) {
  return (
    <group position={position}>
      {/* Central pedestal + crossed foot */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 0.84, 8]} />
        <meshStandardMaterial color="#4e3422" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[0.78, 0.08, 0.12]} />
        <meshStandardMaterial color="#462e1e" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[0.12, 0.08, 0.78]} />
        <meshStandardMaterial color="#462e1e" roughness={0.88} />
      </mesh>
      {/* Round tabletop */}
      <mesh position={[0, 0.86, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.68, 0.66, 0.09, 14]} />
        <meshStandardMaterial map={woodMap} color="#7a5337" roughness={0.8} />
      </mesh>
      {/* Light snow patch on edge */}
      <mesh position={[-0.28, 0.91, -0.22]}>
        <cylinderGeometry args={[0.24, 0.26, 0.03, 10]} />
        <meshStandardMaterial color="#eef5fd" roughness={0.92} />
      </mesh>
      {hasMugs && (
        <>
          <mesh position={[0.18, 0.96, 0.14]} castShadow>
            <cylinderGeometry args={[0.055, 0.048, 0.11, 8]} />
            <meshStandardMaterial color="#f5e9d6" roughness={0.45} />
          </mesh>
          <mesh position={[0.31, 0.96, -0.02]} castShadow>
            <cylinderGeometry args={[0.055, 0.048, 0.11, 8]} />
            <meshStandardMaterial color="#b53330" roughness={0.45} />
          </mesh>
        </>
      )}
    </group>
  );
}

/**
 * Single-story dark-cedar Nordic ski station & hot-drink supply cabin on the right side
 * of the finish clearing, complete with thick snow roof, chimney smoke, Christmas gable wreath,
 * open hot-drink counter window, chalkboard menu, firewood stack, ski rack, stone fire pit,
 * and two casual round wooden tables.
 */
export function FinishLodgeAndSupply({ frame }: { frame: PlazaFrame }) {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const wood = useMemo(() => getDirectionalWoodTextures('vertical'), []);

  const menuTex = useMemo(
    () =>
      createWoodSignTexture(['热饮补给', '热可可 · 热红酒', '姜茶 · 肉桂卷'], {
        width: 256,
        height: 320,
        bg: '#23282e',
        border: '#63432b',
        fg: '#f2ece1',
        fontSize: 36,
        subFontSize: 26,
      }),
    [],
  );

  // Exact triangular gable wall geometry matching the 0.506 rad pitched roof
  const gableGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-4.38, 3.44);
    shape.lineTo(4.38, 3.44);
    shape.lineTo(0, 5.9);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
    geo.translate(0, 0, -0.08);
    return geo;
  }, []);

  useEffect(
    () => () => {
      menuTex.dispose();
      gableGeo.dispose();
    },
    [menuTex, gableGeo],
  );

  const cabinPos = useMemo(() => plazaGroundedWorld(frame, 13.8, -11.2, 3.6, 0.22), [frame]);
  const cabinRotY = frame.yaw - 0.38;

  const firePitPos = useMemo(() => plazaGroundedWorld(frame, 9.2, -3.6, 0.85, 0.08), [frame]);
  const tableAPos = useMemo(() => plazaToWorld(frame, 6.4, -3.3, -0.04), [frame]);
  const tableBPos = useMemo(() => plazaToWorld(frame, 11.7, -4.3, -0.04), [frame]);
  const rightRackPos = useMemo(() => plazaGroundedWorld(frame, 14.5, -5.0, 0.8, 0.06), [frame]);

  // Low circular stone ring around the fire pit
  const pitStones = useMemo(() => {
    const list: { x: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.78 + (i % 2) * 0.04;
      list.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        sx: 0.26 + (i % 3) * 0.03,
        sy: 0.19 + (i % 2) * 0.04,
        sz: 0.22,
        ry: a + 0.4,
      });
    }
    return list;
  }, []);

  // Subtle Christmas wreath puffs on cabin gable
  const wreathPuffs = useMemo(() => {
    const arr: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      arr.push([Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0]);
    }
    return arr;
  }, []);

  const flameOuterRef = useRef<THREE.Mesh>(null);
  const flameInnerRef = useRef<THREE.Mesh>(null);
  const fireLightRef = useRef<THREE.PointLight>(null);
  const embersRef = useRef<THREE.Group>(null);
  const smokeRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const store = useMontBlancStore.getState();
    const isAerialNear = store.phase === 'aerial' && store.aerialFocusZ < -2200;
    if (!isAerialNear && liveSkier.z > -2260) return;

    const t = clock.elapsedTime;
    const flicker =
      0.88 + 0.12 * Math.sin(t * 7.4) + 0.07 * Math.sin(t * 13.7 + 1.1);
    const fireBoost = store.lighting === 'aurora' ? 1.35 : store.lighting === 'summit' ? 0.55 : 1.05;

    if (flameOuterRef.current) {
      flameOuterRef.current.scale.set(
        0.92 + 0.1 * Math.sin(t * 6.2),
        0.85 + 0.26 * flicker,
        0.92 + 0.1 * Math.cos(t * 5.7),
      );
    }
    if (flameInnerRef.current) {
      flameInnerRef.current.scale.set(
        0.9 + 0.08 * Math.cos(t * 8.1),
        0.8 + 0.3 * flicker,
        0.9 + 0.08 * Math.sin(t * 7.3),
      );
    }
    if (fireLightRef.current) {
      fireLightRef.current.intensity = 2.6 * flicker * fireBoost;
    }

    // Gentle rising embers above fire pit
    if (embersRef.current) {
      embersRef.current.children.forEach((child, i) => {
        const phase = (t * 0.42 + i / 8) % 1;
        const a = t * 1.1 + i * 2.1;
        const spread = 0.08 + phase * 0.35;
        child.position.set(
          Math.cos(a) * spread,
          0.35 + phase * 1.75,
          Math.sin(a) * spread,
        );
        const s = Math.sin(phase * Math.PI) * 0.042;
        child.scale.setScalar(Math.max(0.001, s));
      });
    }

    // Gentle rising warm chimney smoke wisps
    if (smokeRef.current) {
      smokeRef.current.children.forEach((child, i) => {
        const phase = (t * 0.18 + i / 6) % 1;
        child.position.set(
          phase * 0.9 + Math.sin(t * 0.8 + i) * 0.22,
          phase * 3.4,
          -phase * 0.45,
        );
        const s = 0.28 + phase * 0.72;
        child.scale.setScalar(s);
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(phase * Math.PI) * 0.22;
      });
    }
  });

  const windowGlow = lightingKey === 'summit' ? 0.62 : lightingKey === 'aurora' ? 1.25 : 1.0;

  return (
    <group>
      {/* ① SINGLE-STORY DARK-CEDAR SKI STATION & HOT-DRINK SUPPLY CABIN */}
      <group position={cabinPos} rotation={[0, cabinRotY, 0]}>
        {/* Deep Stone Foundation Plinth (prevents floating on sloped snow) */}
        <mesh position={[0, -0.35, 0]} receiveShadow>
          <boxGeometry args={[9.1, 1.5, 6.2]} />
          <meshStandardMaterial color="#676e79" roughness={0.94} />
        </mesh>

        {/* Main Timber Cabin Walls */}
        <mesh position={[0, 1.95, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.8, 3.1, 5.8]} />
          <meshStandardMaterial map={wood.map} color="#583a27" roughness={0.86} />
        </mesh>

        {/* Corner Dark-Cedar Trim Posts */}
        {[-4.38, 4.38].map((cx) =>
          [-2.88, 2.88].map((cz) => (
            <mesh key={`${cx}-${cz}`} position={[cx, 1.95, cz]} castShadow>
              <boxGeometry args={[0.24, 3.16, 0.24]} />
              <meshStandardMaterial color="#3d2719" roughness={0.88} />
            </mesh>
          )),
        )}

        {/* Triangular Gable End Walls (Front +Z and Back -Z, flush with roof pitch) */}
        {[2.82, -2.82].map((gz, i) => (
          <mesh key={i} geometry={gableGeo} position={[0, 0, gz]} castShadow receiveShadow>
            <meshStandardMaterial color="#523523" roughness={0.86} />
          </mesh>
        ))}

        {/* Pitched Roof Slopes (Wood soffits + Thick Snow Blankets, exact 0.506 rad match) */}
        {[-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 2.48, 4.55, 0]}
            rotation={[0, 0, -side * 0.506]}
          >
            {/* Dark roof timber board */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[5.78, 0.18, 7.2]} />
              <meshStandardMaterial color="#3b2619" roughness={0.88} />
            </mesh>
            {/* Thick soft white snow blanket on roof */}
            <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
              <boxGeometry args={[5.92, 0.34, 7.36]} />
              <meshStandardMaterial color="#eef5fd" roughness={0.92} />
            </mesh>
          </group>
        ))}
        {/* Rounded Snow Roof Ridge */}
        <mesh position={[0, 6.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.26, 0.26, 7.36, 8]} />
          <meshStandardMaterial color="#eef5fd" roughness={0.92} />
        </mesh>

        {/* Stone Chimney + Gentle Rising Smoke */}
        <group position={[2.2, 5.55, -0.6]}>
          <mesh castShadow>
            <boxGeometry args={[0.92, 1.85, 0.92]} />
            <meshStandardMaterial color="#6e7580" roughness={0.94} />
          </mesh>
          <mesh position={[0, 0.98, 0]}>
            <boxGeometry args={[1.04, 0.14, 1.04]} />
            <meshStandardMaterial color="#eef5fd" roughness={0.92} />
          </mesh>
          <group ref={smokeRef} position={[0, 1.15, 0]}>
            {Array.from({ length: 6 }).map((_, si) => (
              <mesh key={si}>
                <sphereGeometry args={[0.42, 7, 7]} />
                <meshBasicMaterial
                  color="#edf3fc"
                  transparent
                  opacity={0.16}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </group>
        </group>

        {/* Pine Christmas Wreath with Red Bow on Front Gable */}
        <group position={[0, 4.45, 2.98]}>
          {wreathPuffs.map((p, idx) => (
            <mesh key={idx} position={p}>
              <dodecahedronGeometry args={[0.15, 0]} />
              <meshStandardMaterial color="#234c33" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, -0.45, 0.08]}>
            <boxGeometry args={[0.26, 0.14, 0.08]} />
            <meshStandardMaterial color="#b32028" roughness={0.55} />
          </mesh>
          {[-0.08, 0.08].map((rx, idx) => (
            <mesh
              key={idx}
              position={[rx, -0.6, 0.08]}
              rotation={[0, 0, rx < 0 ? 0.22 : -0.22]}
            >
              <boxGeometry args={[0.09, 0.26, 0.05]} />
              <meshStandardMaterial color="#b32028" roughness={0.55} />
            </mesh>
          ))}
        </group>

        {/* Front-Left Wooden Door with Warm Glass Panes */}
        <group position={[-2.55, 1.5, 2.93]}>
          <mesh>
            <boxGeometry args={[1.28, 2.25, 0.1]} />
            <meshStandardMaterial color="#3c2518" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.42, 0.06]}>
            <planeGeometry args={[0.78, 0.85]} />
            <meshBasicMaterial
              color={[2.0 * windowGlow, 1.38 * windowGlow, 0.62 * windowGlow]}
              toneMapped={false}
            />
          </mesh>
          {/* Door mullions */}
          <mesh position={[0, 0.42, 0.07]}>
            <boxGeometry args={[0.8, 0.05, 0.03]} />
            <meshStandardMaterial color="#3c2518" />
          </mesh>
          <mesh position={[0, 0.42, 0.07]}>
            <boxGeometry args={[0.05, 0.87, 0.03]} />
            <meshStandardMaterial color="#3c2518" />
          </mesh>
        </group>

        {/* Front-Right Open HOT-DRINK & SNACK SUPPLY WINDOW (热饮补给窗) */}
        <group position={[1.25, 1.85, 2.92]}>
          {/* Recessed warm glowing interior counter backdrop */}
          <mesh position={[0, 0, -0.05]}>
            <boxGeometry args={[3.35, 1.62, 0.14]} />
            <meshStandardMaterial color="#3c2518" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0, 0.04]}>
            <planeGeometry args={[3.1, 1.38]} />
            <meshBasicMaterial
              color={[2.15 * windowGlow, 1.48 * windowGlow, 0.68 * windowGlow]}
              toneMapped={false}
            />
          </mesh>

          {/* Service Counter Shelf */}
          <mesh position={[0, -0.74, 0.34]} castShadow receiveShadow>
            <boxGeometry args={[3.55, 0.14, 0.68]} />
            <meshStandardMaterial map={wood.map} color="#764f33" roughness={0.8} />
          </mesh>

          {/* Counter Items: Coffee Urn, Cocoa Mugs, Snack Tray */}
          <mesh position={[-1.02, -0.42, 0.32]} castShadow>
            <cylinderGeometry args={[0.16, 0.18, 0.48, 10]} />
            <meshStandardMaterial color="#8c96a4" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[-0.45, -0.58, 0.36]}>
            <cylinderGeometry args={[0.06, 0.05, 0.13, 8]} />
            <meshStandardMaterial color="#f6ebda" roughness={0.45} />
          </mesh>
          <mesh position={[-0.25, -0.58, 0.42]}>
            <cylinderGeometry args={[0.06, 0.05, 0.13, 8]} />
            <meshStandardMaterial color="#b93232" roughness={0.45} />
          </mesh>
          <mesh position={[0.75, -0.62, 0.34]}>
            <boxGeometry args={[0.78, 0.06, 0.34]} />
            <meshStandardMaterial color="#a67c52" roughness={0.78} />
          </mesh>
          {[-0.2, 0, 0.2].map((bx, i) => (
            <mesh key={i} position={[0.75 + bx, -0.54, 0.34]}>
              <sphereGeometry args={[0.085, 7, 6]} />
              <meshStandardMaterial color="#c98442" roughness={0.72} />
            </mesh>
          ))}

          {/* Overhanging Snow-Topped Awning Eave over Supply Counter */}
          <group position={[0, 0.94, 0.52]} rotation={[0.28, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[3.72, 0.12, 1.18]} />
              <meshStandardMaterial color="#4e3220" roughness={0.86} />
            </mesh>
            <mesh position={[0, 0.14, 0]}>
              <boxGeometry args={[3.78, 0.18, 1.24]} />
              <meshStandardMaterial color="#eef5fd" roughness={0.92} />
            </mesh>
          </group>

          {/* Warm Hanging Bulbs under Supply Eave */}
          {[-1.1, 0, 1.1].map((bx, i) => (
            <mesh key={i} position={[bx, 0.72, 0.62]}>
              <sphereGeometry args={[0.08, 7, 7]} />
              <meshBasicMaterial
                color={[2.6 * windowGlow, 1.85 * windowGlow, 0.8 * windowGlow]}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>

        {/* Side Warm Glowing Windows (Right wall +X facing clearing & Left wall -X) */}
        {[
          { x: 4.44, z: -1.1, ry: Math.PI / 2 },
          { x: 4.44, z: 1.15, ry: Math.PI / 2 },
          { x: -4.44, z: 0.2, ry: -Math.PI / 2 },
        ].map((w, idx) => (
          <group key={idx} position={[w.x, 1.98, w.z]} rotation={[0, w.ry, 0]}>
            <mesh>
              <boxGeometry args={[1.48, 1.24, 0.08]} />
              <meshStandardMaterial color="#3c2518" roughness={0.86} />
            </mesh>
            <mesh position={[0, 0, 0.05]}>
              <planeGeometry args={[1.26, 1.02]} />
              <meshBasicMaterial
                color={[2.1 * windowGlow, 1.44 * windowGlow, 0.64 * windowGlow]}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0, 0.06]}>
              <boxGeometry args={[1.28, 0.06, 0.03]} />
              <meshStandardMaterial color="#3c2518" />
            </mesh>
            <mesh position={[0, 0, 0.06]}>
              <boxGeometry args={[0.06, 1.04, 0.03]} />
              <meshStandardMaterial color="#3c2518" />
            </mesh>
            {/* Snow sill */}
            <mesh position={[0, -0.62, 0.09]}>
              <boxGeometry args={[1.56, 0.1, 0.18]} />
              <meshStandardMaterial color="#edf4fc" roughness={0.92} />
            </mesh>
          </group>
        ))}

        {/* Low Front Wooden Porch Deck + Corner Posts */}
        <mesh position={[0, 0.34, 3.85]} castShadow receiveShadow>
          <boxGeometry args={[9.0, 0.24, 2.0]} />
          <meshStandardMaterial map={wood.map} color="#63422b" roughness={0.85} />
        </mesh>
        {/* Front-left low porch railing */}
        <mesh position={[-3.35, 1.05, 4.75]} castShadow>
          <boxGeometry args={[2.1, 0.09, 0.1]} />
          <meshStandardMaterial color="#583a26" roughness={0.86} />
        </mesh>
        {[-4.3, -2.4].map((rx) => (
          <mesh key={rx} position={[rx, 0.72, 4.75]} castShadow>
            <boxGeometry args={[0.11, 0.76, 0.11]} />
            <meshStandardMaterial color="#4e3321" roughness={0.88} />
          </mesh>
        ))}

        {/* Standing A-Frame Chalkboard Menu near Supply Window */}
        <group position={[3.35, 0.96, 4.15]} rotation={[0, -0.25, 0]}>
          <mesh rotation={[-0.14, 0, 0]} castShadow>
            <boxGeometry args={[0.72, 0.98, 0.05]} />
            <meshStandardMaterial color="#583a26" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0, 0.035]} rotation={[-0.14, 0, 0]}>
            <planeGeometry args={[0.64, 0.88]} />
            <meshStandardMaterial map={menuTex} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0, -0.18]} rotation={[0.14, 0, 0]}>
            <boxGeometry args={[0.72, 0.98, 0.05]} />
            <meshStandardMaterial color="#4a301e" roughness={0.88} />
          </mesh>
        </group>

        {/* Small Stacked Firewood Pile under Right Eave */}
        <group position={[4.75, 0.65, -0.2]}>
          {[0, 0.22, 0.44].map((ly, row) =>
            [-0.22, 0, 0.22].map((lz, col) => (
              <mesh
                key={`${row}-${col}`}
                position={[0, ly, lz + (row % 2) * 0.08]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
              >
                <cylinderGeometry args={[0.09, 0.09, 0.72, 7]} />
                <meshStandardMaterial color="#6e4b31" roughness={0.9} />
              </mesh>
            )),
          )}
        </group>
      </group>

      {/* ② OUTDOOR STONE FIRE PIT & WARM FLICKERING FLAMES */}
      <group position={firePitPos}>
        {/* Cobblestone ring */}
        {pitStones.map((st, idx) => (
          <mesh
            key={idx}
            position={[st.x, st.sy * 0.55, st.z]}
            rotation={[0, st.ry, 0]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[st.sx, 0]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#747c87' : '#5e6570'} roughness={0.95} />
          </mesh>
        ))}
        {/* Dark ash bed + crossed logs */}
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.68, 0.72, 0.14, 12]} />
          <meshStandardMaterial color="#27211f" roughness={0.98} />
        </mesh>
        {[0.3, 1.35, 2.35].map((ang, i) => (
          <mesh key={i} position={[0, 0.2, 0]} rotation={[0.25, ang, Math.PI / 2]}>
            <cylinderGeometry args={[0.075, 0.085, 0.92, 6]} />
            <meshStandardMaterial color="#3c2618" roughness={0.94} />
          </mesh>
        ))}
        {/* Warm animated flames */}
        <mesh ref={flameOuterRef} position={[0, 0.52, 0]}>
          <coneGeometry args={[0.32, 0.72, 7]} />
          <meshBasicMaterial color={[2.8, 1.25, 0.25]} toneMapped={false} />
        </mesh>
        <mesh ref={flameInnerRef} position={[0.03, 0.46, -0.02]}>
          <coneGeometry args={[0.18, 0.52, 6]} />
          <meshBasicMaterial color={[3.2, 2.35, 0.85]} toneMapped={false} />
        </mesh>
        {/* Rising sparks */}
        <group ref={embersRef}>
          {Array.from({ length: 8 }).map((_, ei) => (
            <mesh key={ei}>
              <sphereGeometry args={[1, 5, 5]} />
              <meshBasicMaterial color={[3.0, 1.85, 0.55]} toneMapped={false} />
            </mesh>
          ))}
        </group>
        {/* Local warm firelight */}
        <pointLight
          ref={fireLightRef}
          position={[0, 1.1, 0]}
          color="#ff9f45"
          intensity={2.4}
          distance={13}
          decay={1.6}
        />
      </group>

      {/* ③ TWO CASUAL ROUND WOODEN TABLES */}
      <RoundTimberTable position={tableAPos} woodMap={wood.map} hasMugs />
      <RoundTimberTable position={tableBPos} woodMap={wood.map} hasMugs={false} />

      {/* ④ RIGHT-SIDE SNOWBOARD & SKI RACK BESIDE CABIN */}
      <WoodenSkiRack
        position={rightRackPos}
        rotationY={frame.yaw - 0.55}
        woodMap={wood.map}
        seedOffset={2}
      />
    </group>
  );
}
