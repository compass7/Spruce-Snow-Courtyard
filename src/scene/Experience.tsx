import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { useWorldStore } from '../store/useWorldStore';
import { useGameStore } from '../store/useGameStore';
import { EnvironmentController } from './environment/EnvironmentController';
import { SkyAndAurora } from './environment/SkyAndAurora';
import { DynamicLights } from './environment/DynamicLights';
import { WeatherSystem } from './environment/WeatherSystem';
import { CourtyardTerrain } from './showcase/CourtyardTerrain';
import { HeroChristmasSpruce } from './showcase/HeroChristmasSpruce';
import { SnowCourtyardArchitecture } from './showcase/SnowCourtyardArchitecture';
import { VillageBackdrop } from './showcase/VillageBackdrop';
import { SkiWorld } from './skiing/SkiWorld';
import { SkiBackdrop } from './skiing/SkiBackdrop';
import { CameraDirector } from './CameraDirector';

export function Experience() {
  const quality = useWorldStore((s) => s.quality);
  const mode = useGameStore((s) => s.mode);

  const showShowcase = mode === 'showcase' || mode === 'entering_ski' || mode === 'exiting_ski';

  return (
    <>
      <fogExp2 attach="fog" args={['#143578', 0.0115]} />

      <EnvironmentController />
      <CameraDirector />
      <SkyAndAurora />
      <DynamicLights />
      <WeatherSystem />

      <group visible={showShowcase}>
        <CourtyardTerrain />
        <HeroChristmasSpruce />
        <SnowCourtyardArchitecture />
        <VillageBackdrop />
      </group>

      <SkiBackdrop />
      <SkiWorld />

      {quality !== 'low' && (
        <EffectComposer multisampling={quality === 'high' ? 4 : 0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={0.94}
            luminanceSmoothing={0.28}
            intensity={quality === 'high' ? 0.78 : 0.6}
          />
        </EffectComposer>
      )}
    </>
  );
}
