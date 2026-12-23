export type GamePhase = 'intro' | 'playing' | 'paused' | 'aerial' | 'finished' | 'fallen';

export type CameraMode = 'cinematic' | 'chase' | 'pov';

export type LightingPreset = 'alpenglow' | 'summit' | 'aurora';

export interface LandmarkInfo {
  id: string;
  index: number;
  alpineName: string;
  chineseName: string;
  elevationM: number;
  distanceZ: number;
  subtitle: string;
}

export interface LightingConfig {
  id: LightingPreset;
  label: string;
  sunDirection: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  ambientSkyColor: string;
  ambientGroundColor: string;
  ambientIntensity: number;
  shadowTint: string;
  alpenglowColor: string;
  valleyShadeColor: string;
  fogColor: string;
  horizonColor: string;
  midSkyColor: string;
  zenithColor: string;
  exposure: number;
  isSunsetMode: boolean;
}

export const COURSE_LENGTH = 2600; // 2.6km healing Altay sunset snowboard run (~1 song!)
export const SUMMIT_ELEVATION = 2850; // Summit Sunset Crest (m)
export const FINISH_ELEVATION = 1560; // Valley Sunset Lodge (m)

export const MONT_BLANC_LANDMARKS: LandmarkInfo[] = [
  {
    id: 'sunset-summit',
    index: 1,
    alpineName: 'SUNSET CREST',
    chineseName: '落日山顶大道',
    elevationM: 2850,
    distanceZ: 0,
    subtitle: '金色落日 · 玫瑰粉雪宽道启程',
  },
  {
    id: 'golden-carve',
    index: 2,
    alpineName: 'ALPENGLOW CURVE',
    chineseName: '金山蜿蜒长弯',
    elevationM: 2520,
    distanceZ: 650,
    subtitle: '逆光造雪雾幕 · 压雪宽道连贯换刃',
  },
  {
    id: 'gondola-canyon',
    index: 3,
    alpineName: 'GONDOLA CANYON',
    chineseName: '暮光缆车峡谷',
    elevationM: 2180,
    distanceZ: 1350,
    subtitle: '淡蓝紫暮光雪道 · 日照金山与空中缆车',
  },
  {
    id: 'twilight-run',
    index: 4,
    alpineName: 'TWILIGHT AVENUE',
    chineseName: '晚霞灯火雪廊',
    elevationM: 1840,
    distanceZ: 2050,
    subtitle: '雪场暖灯初亮 · 高速顺滑收尾段',
  },
  {
    id: 'sunset-lodge',
    index: 5,
    alpineName: 'SUNSET STATION',
    chineseName: '阿勒泰日落驿站',
    elevationM: 1560,
    distanceZ: COURSE_LENGTH,
    subtitle: '一首歌的时间 · 治愈雪山速通抵达',
  },
];

export const LIGHTING_PRESETS: Record<LightingPreset, LightingConfig> = {
  // Default: Xinjiang / Altay Sunset Alpenglow (Exact Reference Video & Concept Art!)
  alpenglow: {
    id: 'alpenglow',
    label: '落日金山',
    sunDirection: [-0.34, 0.086, -0.936],
    sunColor: '#ffaa6e',
    sunIntensity: 3.1,
    ambientSkyColor: '#a89ad4',
    ambientGroundColor: '#565985',
    ambientIntensity: 0.94,
    shadowTint: '#3e4d8a',
    alpenglowColor: '#ff8ea6',
    valleyShadeColor: '#909ec8',
    fogColor: '#d9a8b8',
    horizonColor: '#ffb578',
    midSkyColor: '#9c7eb8',
    zenithColor: '#2c3d7a',
    exposure: 1.06,
    isSunsetMode: true,
  },
  // Crisp Bluebird Altay Winter Daylight
  summit: {
    id: 'summit',
    label: '晴雪蓝天',
    sunDirection: [0.58, 0.48, -0.66],
    sunColor: '#fff8ee',
    sunIntensity: 2.75,
    ambientSkyColor: '#86c5f7',
    ambientGroundColor: '#5a7ea3',
    ambientIntensity: 1.02,
    shadowTint: '#527eb8',
    alpenglowColor: '#e8f4ff',
    valleyShadeColor: '#b8d4f0',
    fogColor: '#cfe4f7',
    horizonColor: '#e6f3ff',
    midSkyColor: '#69a8e6',
    zenithColor: '#1d5da8',
    exposure: 0.98,
    isSunsetMode: false,
  },
  // Blue Hour Twilight Night-Skiing
  aurora: {
    id: 'aurora',
    label: '夜滑',
    sunDirection: [-0.45, 0.34, -0.82],
    sunColor: '#8cb8f5',
    sunIntensity: 1.35,
    ambientSkyColor: '#3a62ab',
    ambientGroundColor: '#1d315e',
    ambientIntensity: 0.92,
    shadowTint: '#203870',
    alpenglowColor: '#6bb4ff',
    valleyShadeColor: '#4c6ba8',
    fogColor: '#1e3973',
    horizonColor: '#2d5296',
    midSkyColor: '#173470',
    zenithColor: '#09183d',
    exposure: 1.08,
    isSunsetMode: false,
  },
};

export interface SnowCannonPlacement {
  id: string;
  x: number;
  z: number;
  side: 'left' | 'right';
  aimX: number;
}

export interface FellowRiderSpec {
  id: string;
  startZ: number;
  baseOffsetRatio: number; // -0.65..0.65 across piste width
  weaveAmp: number;
  weaveFreq: number;
  phase: number;
  speedMs: number;
  jacketColor: string;
  pantsColor: string;
  helmetColor: string;
  isSnowboard: boolean;
  backpack: boolean;
}

export interface ScrubCluster {
  x: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
  isRock: boolean;
}

export interface TrailLampPlacement {
  x: number;
  z: number;
  side: 'left' | 'right';
}
