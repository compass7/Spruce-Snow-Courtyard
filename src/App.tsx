import { Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldOrchestrator } from './scene/WorldOrchestrator';
import { ShowcaseHUD } from './components/ShowcaseHUD';
import { MontBlancHUD } from './montblanc/ui/MontBlancHUD';
import { SceneTransitionOverlay } from './components/SceneTransitionOverlay';
import { useAppModeStore } from './store/useAppModeStore';
import { soundManager } from './audio/SoundManager';
import { alpineAudio } from './montblanc/audio/AlpineAudio';
import { OrientationButton, useLandscape } from './components/OrientationButton';

export function App() {
  const [ready, setReady] = useState(false);
  const [curtainRemoved, setCurtainRemoved] = useState(false);
  const activeScene = useAppModeStore((s) => s.activeScene);
  const { rotated, toggle, mapPointer } = useLandscape();
  const orientationButton = <OrientationButton rotated={rotated} onToggle={toggle} />;

  const handleWarmedUp = useCallback(() => {
    setReady(true);
  }, []);

  // Remove opening curtain from DOM cleanly after fade-out finishes
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setCurtainRemoved(true), 560);
    return () => window.clearTimeout(t);
  }, [ready]);

  // Unlock procedural Web Audio engines on first user interaction
  useEffect(() => {
    const unlock = () => {
      soundManager.unlock();
      alpineAudio.unlock();
      soundManager.setShowcaseAmbient(useAppModeStore.getState().activeScene === 'showcase');
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <div className={`world-stage relative w-full h-full overflow-hidden bg-[#07101d] ${rotated ? 'rotated' : ''}`}>
      <Canvas
        resize={{ offsetSize: true, debounce: 0 }}
        onPointerDownCapture={mapPointer}
        onPointerMoveCapture={mapPointer}
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ position: [0.05, 2.22, 14.7], fov: 45, near: 0.25, far: 7200 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
      >
        <Suspense fallback={null}>
          <WorldOrchestrator onWarmedUp={handleWarmedUp} />
        </Suspense>
      </Canvas>

      {/* Active World HUD */}
      {activeScene === 'showcase'
        ? <ShowcaseHUD orientationButton={orientationButton} />
        : <MontBlancHUD orientationButton={orientationButton} />}

      {/* Smooth Atmospheric Mist & Starlight Crossfade Veil */}
      <SceneTransitionOverlay />

      {/* Opening Curtain (fades smoothly once both worlds' shaders are pre-compiled) */}
      {!curtainRemoved && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0a1d47] text-white transition-opacity duration-500 ease-out ${
            ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="text-2xl font-light tracking-[0.22em]">
            云杉雪院
          </div>
          <div className="mt-4 h-[2px] w-24 overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-1/2 bg-[#ebd084] animate-pulse" />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
