export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonPreset {
  id: SeasonId;
  label: string;
  enLabel: string;
  emoji: string;
  snowCoverage: number;      // 0..1 snow on ground & trees
  iceFreeze: number;         // 0..1 glacier lake frozen state
  grassColor: string;
  meadowAccent: string;
  rockColor: string;
  pineColor: string;
  deciduousPrimary: string;  // Maple / Birch primary foliage
  deciduousSecondary: string;// Golden larch / secondary foliage
  deciduousScale: number;    // 0.28 in winter (bare/frosted), 1.0 in summer
  waterColor: string;
  iceColor: string;
  auroraMultiplier: number;
  fogDensityMultiplier: number;
  particleType: 'petals' | 'fireflies' | 'leaves' | 'snow';
  particleColorA: string;
  particleColorB: string;
  particleSpeedY: number;
  christmasDecorFactor: number; // Full ornaments/gifts in winter, subtle in other seasons
}

export const SEASON_ORDER: SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

export const SEASON_PRESETS: Record<SeasonId, SeasonPreset> = {
  spring: {
    id: 'spring',
    label: '春',
    enLabel: 'Spring',
    emoji: '🌸',
    snowCoverage: 0.22,
    iceFreeze: 0.18,
    grassColor: '#6ca859',
    meadowAccent: '#8ec46a',
    rockColor: '#6b7785',
    pineColor: '#286c4b',
    deciduousPrimary: '#94d46c',
    deciduousSecondary: '#f3b7c8',
    deciduousScale: 0.92,
    waterColor: '#37a4b0',
    iceColor: '#cde6f5',
    auroraMultiplier: 0.22,
    fogDensityMultiplier: 0.95,
    particleType: 'petals',
    particleColorA: '#ffd5e5',
    particleColorB: '#fff6d6',
    particleSpeedY: -1.1,
    christmasDecorFactor: 0.35,
  },
  summer: {
    id: 'summer',
    label: '夏',
    enLabel: 'Summer',
    emoji: '☀️',
    snowCoverage: 0.02,
    iceFreeze: 0.0,
    grassColor: '#4c8e44',
    meadowAccent: '#69ab52',
    rockColor: '#626f7d',
    pineColor: '#1e5c3b',
    deciduousPrimary: '#479447',
    deciduousSecondary: '#6bb85a',
    deciduousScale: 1.05,
    waterColor: '#1ab5b5', // Banff Lake Louise glacial turquoise!
    iceColor: '#d8f3fa',
    auroraMultiplier: 0.1,
    fogDensityMultiplier: 0.72,
    particleType: 'fireflies',
    particleColorA: '#e8ff9c',
    particleColorB: '#fff0a6',
    particleSpeedY: 0.35,
    christmasDecorFactor: 0.2,
  },
  autumn: {
    id: 'autumn',
    label: '秋',
    enLabel: 'Autumn',
    emoji: '🍁',
    snowCoverage: 0.1,
    iceFreeze: 0.0,
    grassColor: '#998245',
    meadowAccent: '#b88c42',
    rockColor: '#676e78',
    pineColor: '#1d4d38',
    deciduousPrimary: '#d94524', // Canadian Maple Crimson!
    deciduousSecondary: '#eda126', // Golden Larch / Birch
    deciduousScale: 0.96,
    waterColor: '#2b678a',
    iceColor: '#c5dbe8',
    auroraMultiplier: 0.55,
    fogDensityMultiplier: 1.08,
    particleType: 'leaves',
    particleColorA: '#e8532a',
    particleColorB: '#f2b134',
    particleSpeedY: -1.55,
    christmasDecorFactor: 0.5,
  },
  winter: {
    id: 'winter',
    label: '冬',
    enLabel: 'Winter',
    emoji: '❄️',
    snowCoverage: 1.0,
    iceFreeze: 1.0,
    grassColor: '#9fb4c7',
    meadowAccent: '#dde9f7',
    rockColor: '#566478',
    pineColor: '#1a473a',
    deciduousPrimary: '#8ca1b5',
    deciduousSecondary: '#b8cadb',
    deciduousScale: 0.45,
    waterColor: '#295773',
    iceColor: '#b7daf0',
    auroraMultiplier: 1.0,
    fogDensityMultiplier: 1.0,
    particleType: 'snow',
    particleColorA: '#ffffff',
    particleColorB: '#d8ecff',
    particleSpeedY: -2.2,
    christmasDecorFactor: 1.0,
  },
};
