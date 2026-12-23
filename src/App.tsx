import { Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldOrchestrator } from './scene/WorldOrchestrator';
import { ShowcaseHUD } from './components/ShowcaseHUD';
import { MontBlancHUD } from './montblanc/ui/MontBlancHUD';
import { SceneTransitionOverlay } from './components/SceneTransitionOverlay';
import { OpeningCurtain } from './components/OpeningCurtain';
import { useAppModeStore } from './store/useAppModeStore';
import { soundManager } from './audio/SoundManager';
import { alpineAudio } from './montblanc/audio/AlpineAudio';
import { OrientationButton, useLandscape } from './components/OrientationButton';

export function App() {
  const [ready, setReady] = useState(false);
  const [warmupProgress, setWarmupProgress] = useState(12);
  const [curtainRemoved, setCurtainRemoved] = useState(false);
  const activeScene = useAppModeStore((s) => s.activeScene);
  const { rotated, toggle, mapPointer } = useLandscape();
  const orientationButton = <OrientationButton rotated={rotated} onToggle={toggle} />;

  const handleWarmupProgress = useCallback((progress: number) => {
    setWarmupProgress((prev) => Math.max(prev, progress));
  }, []);

  const handleWarmedUp = useCallback(() => {
    setWarmupProgress(100);
    setReady(true);
  }, []);

  const handleCurtainExited = useCallback(() => {
    setCurtainRemoved(true);
  }, []);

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
    <div className={`world-stage relative w-full h-full overflow-hidden bg-[#0a1d47] ${rotated ? 'rotated' : ''}`}>
      <Canvas
        resize={{ offsetSize: true, debounce: 0 }}
        onPointerDownCapture={mapPointer}
        onPointerMoveCapture={mapPointer}
        shadows="percentage"
        dpr={[1, 1.5]}
        camera={{ position: [0.05, 3.95, 20.6], fov: 46.5, near: 0.25, far: 7200 }}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
      >
        <Suspense fallback={null}>
          <WorldOrchestrator
            onWarmupProgress={handleWarmupProgress}
            onWarmedUp={handleWarmedUp}
          />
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
        <OpeningCurtain
          warmupProgress={warmupProgress}
          warmedUp={ready}
          onExited={handleCurtainExited}
        />
      )}
    </div>
  );
}

export default App;
