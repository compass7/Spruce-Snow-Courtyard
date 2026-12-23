import * as THREE from 'three';
import { lerp, smoothstep } from '../utils/math';

export interface DayNightKeyframe {
  hour: number;
  zenith: string;
  midSky: string;
  horizon: string;
  fog: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
}

/**
 * Calibrated 24-hour winter lighting palette featuring:
 * - Signature Blue Hour (19.75h) matching the rich royal-cobalt twilight & velvety blue snow shadows of the reference video
 * - Alpenglow Dusk (17.5h) matching rosy-peach horizon light & lavender snow shadows
 * - Crisp Winter Noon (12.5h) bright alpine snow light
 * - Midnight Aurora (23.2h / 0.0h) deep sapphire night sky with shimmering northern lights
 */
export const DAY_NIGHT_KEYFRAMES: DayNightKeyframe[] = [
  {
    hour: 0.0,
    zenith: '#050f29',
    midSky: '#0b2052',
    horizon: '#143375',
    fog: '#0f275c',
    sunColor: '#7eb2ff',
    sunIntensity: 0.45,
    hemiSky: '#294c8f',
    hemiGround: '#13244a',
    hemiIntensity: 0.72,
  },
  {
    hour: 5.5,
    zenith: '#10224d',
    midSky: '#264078',
    horizon: '#8a6484',
    fog: '#3d456e',
    sunColor: '#ffb58e',
    sunIntensity: 0.65,
    hemiSky: '#566fa3',
    hemiGround: '#293252',
    hemiIntensity: 0.78,
  },
  {
    hour: 8.0,
    zenith: '#245ea8',
    midSky: '#68a5df',
    horizon: '#ffdbc2',
    fog: '#d5d9e6',
    sunColor: '#ffe3bd',
    sunIntensity: 1.75,
    hemiSky: '#9ec8f2',
    hemiGround: '#60738a',
    hemiIntensity: 0.95,
  },
  {
    hour: 12.5,
    zenith: '#2168bf',
    midSky: '#6eb2ea',
    horizon: '#dceeff',
    fog: '#cde3f7',
    sunColor: '#fff9f0',
    sunIntensity: 2.2,
    hemiSky: '#b8dcff',
    hemiGround: '#758aa3',
    hemiIntensity: 1.12,
  },
  {
    hour: 17.5, // Alpenglow Dusk (Concept 04: bright peach-gold raking sunset + lavender-blue snow shadows!)
    zenith: '#284582',
    midSky: '#7d72a6',
    horizon: '#ffc0a0',
    fog: '#a894b3',
    sunColor: '#ffba82',
    sunIntensity: 2.15,
    hemiSky: '#98a6d9',
    hemiGround: '#585278',
    hemiIntensity: 1.04,
  },
  {
    hour: 19.75, // Signature Royal-Cobalt Blue Hour (Video & Concept 01/02)
    zenith: '#0a2057',
    midSky: '#143985',
    horizon: '#1f4fa3',
    fog: '#143578',
    sunColor: '#78abff',
    sunIntensity: 0.58,
    hemiSky: '#3b6cc4',
    hemiGround: '#1b3570',
    hemiIntensity: 1.02,
  },
  {
    hour: 22.8, // Deep Blue Aurora Night (Concept 03)
    zenith: '#061436',
    midSky: '#0e2861',
    horizon: '#173b82',
    fog: '#112c66',
    sunColor: '#82b4ff',
    sunIntensity: 0.48,
    hemiSky: '#2f569e',
    hemiGround: '#152954',
    hemiIntensity: 0.82,
  },
  {
    hour: 24.0,
    zenith: '#050f29',
    midSky: '#0b2052',
    horizon: '#143375',
    fog: '#0f275c',
    sunColor: '#7eb2ff',
    sunIntensity: 0.45,
    hemiSky: '#294c8f',
    hemiGround: '#13244a',
    hemiIntensity: 0.72,
  },
];

export interface SampledDayNight {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunDirection: THREE.Vector3;
  lightDirection: THREE.Vector3; // Sun during day, Moon at night
  nightFactor: number;           // 0 = full day, 1 = Blue Hour / night
  starFactor: number;
  auroraBaseFactor: number;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

export function createEmptySampledDayNight(): SampledDayNight {
  return {
    zenith: new THREE.Color('#0a2057'),
    midSky: new THREE.Color('#143985'),
    horizon: new THREE.Color('#1f4fa3'),
    fog: new THREE.Color('#143578'),
    sunColor: new THREE.Color('#78abff'),
    sunIntensity: 0.58,
    hemiSky: new THREE.Color('#3b6cc4'),
    hemiGround: new THREE.Color('#1b3570'),
    hemiIntensity: 1.02,
    sunDirection: new THREE.Vector3(-0.3, -0.18, -0.9),
    lightDirection: new THREE.Vector3(-0.55, 0.58, 0.58).normalize(),
    nightFactor: 0.92,
    starFactor: 0.55,
    auroraBaseFactor: 0.32,
  };
}

export function sampleDayNightInto(hourInput: number, out: SampledDayNight): SampledDayNight {
  const hour = ((hourInput % 24) + 24) % 24;

  let k0 = DAY_NIGHT_KEYFRAMES[0];
  let k1 = DAY_NIGHT_KEYFRAMES[DAY_NIGHT_KEYFRAMES.length - 1];
  for (let i = 0; i < DAY_NIGHT_KEYFRAMES.length - 1; i++) {
    if (hour >= DAY_NIGHT_KEYFRAMES[i].hour && hour <= DAY_NIGHT_KEYFRAMES[i + 1].hour) {
      k0 = DAY_NIGHT_KEYFRAMES[i];
      k1 = DAY_NIGHT_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, k1.hour - k0.hour);
  const rawT = (hour - k0.hour) / span;
  const t = rawT * rawT * (3 - 2 * rawT);

  const lerpHex = (target: THREE.Color, a: string, b: string) => {
    _cA.set(a);
    _cB.set(b);
    target.copy(_cA).lerp(_cB, t);
  };

  lerpHex(out.zenith, k0.zenith, k1.zenith);
  lerpHex(out.midSky, k0.midSky, k1.midSky);
  lerpHex(out.horizon, k0.horizon, k1.horizon);
  lerpHex(out.fog, k0.fog, k1.fog);
  lerpHex(out.sunColor, k0.sunColor, k1.sunColor);
  lerpHex(out.hemiSky, k0.hemiSky, k1.hemiSky);
  lerpHex(out.hemiGround, k0.hemiGround, k1.hemiGround);

  out.sunIntensity = lerp(k0.sunIntensity, k1.sunIntensity, t);
  out.hemiIntensity = lerp(k0.hemiIntensity, k1.hemiIntensity, t);

  // High-latitude winter solar arc (low raking sunset behind distant mountains)
  const angle = ((hour - 6.0) / 24.0) * Math.PI * 2.0;
  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);
  const latTilt = 0.68;

  out.sunDirection.set(cosA * 0.92, sinA * latTilt, -Math.abs(sinA) * 0.42 - 0.45).normalize();

  if (out.sunDirection.y >= -0.02) {
    out.lightDirection.copy(out.sunDirection);
    if (out.lightDirection.y < 0.16) {
      out.lightDirection.y = 0.16;
      out.lightDirection.normalize();
    }
  } else {
    // High moon angle casting soft crisp shadows across snowbanks
    out.lightDirection.set(-0.48, 0.62, 0.62).normalize();
  }

  // Warm architectural lights turn on gracefully at Alpenglow Dusk (17.5h) and shine brightest at Blue Hour & Night
  out.nightFactor = smoothstep(0.24, -0.06, out.sunDirection.y);
  // Subtle stars appear during Blue Hour and peak at midnight
  out.starFactor = smoothstep(-0.02, -0.26, out.sunDirection.y);
  // Delicate aurora whispers appear primarily late evening / midnight (21.5h..03.5h)
  const lateNightA = smoothstep(20.6, 22.6, hour);
  const lateNightB = 1.0 - smoothstep(3.2, 5.2, hour);
  out.auroraBaseFactor = Math.max(lateNightA, lateNightB) * smoothstep(-0.06, -0.22, out.sunDirection.y);

  return out;
}

export const TIME_SHORTCUTS = [
  { label: '雪夜', hour: 19.75, icon: 'bluehour' },
  { label: '晴雪正午', hour: 12.5, icon: 'sun' },
  { label: '黄昏余晖', hour: 17.5, icon: 'sunset' },
  { label: '极光深夜', hour: 23.0, icon: 'moon' },
] as const;

/**
 * Automatic day/night lighting schedule used when autoTime is active:
 * Lights switch ON at dusk (17:12+) through night and switch OFF after sunrise (06:48+).
 */
export function shouldLightsBeOn(hourInput: number): boolean {
  const hour = ((hourInput % 24) + 24) % 24;
  return hour >= 17.2 || hour < 6.8;
}
