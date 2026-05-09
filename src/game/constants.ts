export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export const ARENA = {
  groundY: 600,
  leftBound: 80,
  rightBound: GAME_WIDTH - 80,
};

export const PLAYER = {
  width: 36,
  height: 64,
  speed: 320,
  dodgeSpeed: 760,
  dodgeDurationMs: 220,
  dodgeCooldownMs: 700,
  invulnDuringDodgeMs: 220,
  maxHp: 100,
  fireCooldownMs: 220,
};

export const BOSS = {
  maxHp: 1500,
  width: 320,
  height: 360,
  centerX: GAME_WIDTH / 2,
  topY: 80,
};

export const PROJECTILE = {
  speed: 900,
  damage: 18,
  width: 6,
  height: 18,
};

export const ICE_SHARD = {
  warningDurationMs: 1100,
  fallDurationMs: 600,
  damage: 18,
  width: 18,
  height: 36,
  spacingPx: 220,
  spawnGapMs: 140,
};

export const FROST_BREATH = {
  telegraphMs: 900,
  activeMs: 2000,
  fadeOutMs: 250,
  width: 520,
  height: 220,
  yOffsetFromGround: -90,
  damagePerSecond: 8,
  slowMultiplier: 0.5,
  slowRefreshMs: 220,
};

export const GROUND_SLAM = {
  telegraphMs: 850,
  shockwaveWidth: 90,
  shockwaveHeight: 70,
  shockwaveSpeed: 760,
  damage: 22,
  yOffsetFromGround: -28,
};

export const PHASES = {
  phase2HpRatio: 0.6,
  enrageHpRatio: 0.25,
};

export const BOSS_TUNING = {
  baseAttackIntervalMs: 1500,
  phase2AttackIntervalMs: 1100,
  enrageAttackIntervalMs: 750,
  recoverMs: 500,
  iceShardCountP1: 1,
  iceShardCountP2: 2,
  iceShardCountEnrage: 3,
};
