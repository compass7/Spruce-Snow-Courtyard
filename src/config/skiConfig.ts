export const SKI_CONFIG = {
  // Chunk layout (follows the S-curved mountain spine)
  chunkLength: 100,
  chunkWidth: 118,
  chunkCount: 4,
  trackHalfWidth: 25,       // Playable mountain corridor half-width before steep valley walls
  snowRibbonHalfWidth: 11.5,// White snow ribbon width in Zone 3 (meadow transition)
  slopeAngleRad: 0.305,     // ~17.5° thrilling high-alpine descent

  // Skier kinematics
  baseSpeed: 26,
  minSpeed: 15,
  maxSpeed: 56,
  boostExtraSpeed: 14,
  brakeDecel: 24,
  gravity: 33,
  jumpVelocity: 14.5,
  rampJumpVelocity: 21.5,
  cliffPopVelocity: 10.5,
  steerSpeed: 28,
  maxYaw: 0.68,

  // Gameplay progression
  checkpointInterval: 380,  // Every 380m: Twin Christmas Tree Checkpoint + next alpine zone!
  cliffInterval: 380,       // Natural cliff drop halfway between checkpoints (e.g. 190m, 570m...)
  maxHp: 3,
  invincibleDuration: 1.5,

  // Scoring
  pointsPerMeter: 1.6,
  starPoints: 120,
  gatePoints: 180,
  bushPoints: 60,
  nearMissPoints: 160,
  flipPoints: 260,
  spinPoints: 200,
  grabPoints: 140,
  checkpointPoints: 500,
};

export interface SkiZoneMeta {
  index: number;
  name: string;
  badge: string;
  meadowTarget: number;  // 0 = pure winter snow, 1 = snow ribbon bordered by bright green meadow
  cliffFactor: number;   // 0..1 slate granite exposure
  bushDensity: number;   // 0..1 pass-through alpine shrub density
}

export const SKI_ZONES: SkiZoneMeta[] = [
  {
    index: 0,
    name: '极地粉雪峰顶',
    badge: '🏔️ Zone 1 · 极地粉雪峰顶',
    meadowTarget: 0.0,
    cliffFactor: 0.35,
    bushDensity: 0.15,
  },
  {
    index: 1,
    name: '花岗岩断崖峡谷',
    badge: '🪨 Zone 2 · 花岗岩断崖峡谷',
    meadowTarget: 0.18,
    cliffFactor: 0.85,
    bushDensity: 0.35,
  },
  {
    index: 2,
    name: '山脊绿草雪带',
    badge: '🌿 Zone 3 · 山脊绿草雪带',
    meadowTarget: 1.0,
    cliffFactor: 0.55,
    bushDensity: 1.0,
  },
  {
    index: 3,
    name: '冰川密林冲刺',
    badge: '🌲 Zone 4 · 冰川密林冲刺',
    meadowTarget: 0.28,
    cliffFactor: 0.45,
    bushDensity: 0.55,
  },
];
