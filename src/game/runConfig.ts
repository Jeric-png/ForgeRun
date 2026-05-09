/** Six-color palette derived from the user's prompt via gpt-4o-mini at asset-gen time.
 *  Every number is a Phaser-compatible integer (e.g. 0xcbe6ff). */
export type GamePalette = {
  projectileFill: number;   // Boss shard / main hazard fill
  projectileGlow: number;   // Shard outline / glow
  warningMarker: number;    // Ground warning circle
  areaEffect: number;       // Frost breath / area zone fill
  playerBullet: number;     // Player's bullet fill
  bossAura: number;         // Boss background aura tint
  shockwave: number;        // Ground-slam shockwave
};

export const DEFAULT_PALETTE: GamePalette = {
  projectileFill: 0xcbe6ff,
  projectileGlow: 0x9ccdff,
  warningMarker:  0x9ccdff,
  areaEffect:     0xcbe6ff,
  playerBullet:   0xeaf6ff,
  bossAura:       0x3a92ff,
  shockwave:      0xffb800,
};

export type ArenaPreset = "winter_mbs" | "coastal_storm" | "frozen_tundra";
export type BossArchetype = "frost_colossus" | "crystal_titan" | "shadow_frost";
export type WeaponStyle = "energy_rifle" | "plasma_cannon" | "arc_blaster";
export type StyleTag = "heavy_snow" | "neon_lights" | "golden_hour" | "storm_clouds";
export type PhaseIndex = 1 | 2 | 3;
export type CoverObjectConfig = {
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
};
export type BoostZoneConfig = {
  x: number;
  width: number;
  speedMultiplier: number;
};
export type WeaponConfig = {
  label: string;
  fireCooldownMs: number;
  projectileDamage: number;
  projectileSpeed: number;
  projectileWidth: number;
  projectileHeight: number;
  pelletCount: number;
  spreadRadians: number;
  pierce: number;
  ultimateGainOnFire: number;
  ultimateGainOnHit: number;
  meterMax: number;
};
export type ArenaConfig = {
  label: string;
  leftBound: number;
  rightBound: number;
  hazardSnapPoints: number[];
  coverObjects: CoverObjectConfig[];
  boostZones: BoostZoneConfig[];
};
export type BossConfig = {
  label: string;
  attackWeights: Record<PhaseIndex, { ice_shards: number; frost_breath: number; ground_slam: number }>;
  attackIntervalMultiplier: number;
  shardCountBonus: number;
  slamRepeats: number;
  breathRepeats: number;
  aggressionBias: number;
  movementChaosBias: number;
};

export type RunSetup = {
  arena: ArenaPreset;
  boss: BossArchetype;
  weapon: WeaponStyle;
  tags: StyleTag[];
};

export type GeneratedAssets = {
  backgroundUrl: string | null;
  bossSplashUrl: string | null;
  characterUrl: string | null;
  phase3BossUrl?: string | null;
  sourceAssetId?: string | null;
  sourceAssetLabel?: string | null;
  usingGenerated: boolean;
  palette: GamePalette;
};

export const ARENA_LABELS: Record<ArenaPreset, string> = {
  winter_mbs: "Winter Marina Bay",
  coastal_storm: "Coastal Storm",
  frozen_tundra: "Frozen Tundra",
};

export const BOSS_LABELS: Record<BossArchetype, string> = {
  frost_colossus: "Frost Colossus",
  crystal_titan: "Crystal Titan",
  shadow_frost: "Shadow Frost",
};

export const WEAPON_LABELS: Record<WeaponStyle, string> = {
  energy_rifle: "Energy Rifle",
  plasma_cannon: "Plasma Cannon",
  arc_blaster: "Arc Blaster",
};

export const TAG_LABELS: Record<StyleTag, string> = {
  heavy_snow: "Heavy Snow",
  neon_lights: "Neon Lights",
  golden_hour: "Golden Hour",
  storm_clouds: "Storm Clouds",
};

export const WEAPON_TINTS: Record<WeaponStyle, number> = {
  energy_rifle: 0x9ccdff,
  plasma_cannon: 0xff7b3a,
  arc_blaster: 0xc07bff,
};

export const WEAPON_CONFIGS: Record<WeaponStyle, WeaponConfig> = {
  energy_rifle: {
    label: "Energy Rifle",
    fireCooldownMs: 210,
    projectileDamage: 18,
    projectileSpeed: 920,
    projectileWidth: 6,
    projectileHeight: 18,
    pelletCount: 1,
    spreadRadians: 0,
    pierce: 0,
    ultimateGainOnFire: 2,
    ultimateGainOnHit: 8,
    meterMax: 100,
  },
  plasma_cannon: {
    label: "Plasma Cannon",
    fireCooldownMs: 420,
    projectileDamage: 34,
    projectileSpeed: 760,
    projectileWidth: 12,
    projectileHeight: 24,
    pelletCount: 1,
    spreadRadians: 0,
    pierce: 1,
    ultimateGainOnFire: 4,
    ultimateGainOnHit: 14,
    meterMax: 120,
  },
  arc_blaster: {
    label: "Arc Blaster",
    fireCooldownMs: 270,
    projectileDamage: 11,
    projectileSpeed: 860,
    projectileWidth: 7,
    projectileHeight: 16,
    pelletCount: 3,
    spreadRadians: 0.22,
    pierce: 0,
    ultimateGainOnFire: 3,
    ultimateGainOnHit: 6,
    meterMax: 90,
  },
};

export const ARENA_CONFIGS: Record<ArenaPreset, ArenaConfig> = {
  winter_mbs: {
    label: "Winter Marina Bay",
    leftBound: 80,
    rightBound: 1200,
    hazardSnapPoints: [180, 380, 560, 760, 940, 1120],
    coverObjects: [
      { x: 360, y: 530, width: 60, height: 130, hp: 55 },
      { x: 940, y: 530, width: 60, height: 130, hp: 55 },
    ],
    boostZones: [],
  },
  coastal_storm: {
    label: "Coastal Storm",
    leftBound: 140,
    rightBound: 1140,
    hazardSnapPoints: [240, 470, 700, 930, 1060],
    coverObjects: [
      { x: 640, y: 528, width: 74, height: 136, hp: 85 },
    ],
    boostZones: [
      { x: 220, width: 120, speedMultiplier: 1.25 },
      { x: 1060, width: 120, speedMultiplier: 1.25 },
    ],
  },
  frozen_tundra: {
    label: "Frozen Tundra",
    leftBound: 60,
    rightBound: 1220,
    hazardSnapPoints: [140, 320, 500, 680, 860, 1040, 1180],
    coverObjects: [
      { x: 520, y: 538, width: 52, height: 118, hp: 45 },
      { x: 760, y: 538, width: 52, height: 118, hp: 45 },
    ],
    boostZones: [
      { x: 360, width: 100, speedMultiplier: 1.18 },
      { x: 920, width: 100, speedMultiplier: 1.18 },
    ],
  },
};

export const BOSS_CONFIGS: Record<BossArchetype, BossConfig> = {
  frost_colossus: {
    label: "Frost Colossus",
    attackWeights: {
      1: { ice_shards: 0.7, frost_breath: 0.3, ground_slam: 0 },
      2: { ice_shards: 0.45, frost_breath: 0.25, ground_slam: 0.3 },
      3: { ice_shards: 0.4, frost_breath: 0.2, ground_slam: 0.4 },
    },
    attackIntervalMultiplier: 1,
    shardCountBonus: 0,
    slamRepeats: 1,
    breathRepeats: 1,
    aggressionBias: 0,
    movementChaosBias: 0,
  },
  crystal_titan: {
    label: "Crystal Titan",
    attackWeights: {
      1: { ice_shards: 0.78, frost_breath: 0.12, ground_slam: 0.1 },
      2: { ice_shards: 0.5, frost_breath: 0.15, ground_slam: 0.35 },
      3: { ice_shards: 0.34, frost_breath: 0.12, ground_slam: 0.54 },
    },
    attackIntervalMultiplier: 0.95,
    shardCountBonus: 1,
    slamRepeats: 2,
    breathRepeats: 1,
    aggressionBias: 0.08,
    movementChaosBias: -0.05,
  },
  shadow_frost: {
    label: "Shadow Frost",
    attackWeights: {
      1: { ice_shards: 0.4, frost_breath: 0.6, ground_slam: 0 },
      2: { ice_shards: 0.34, frost_breath: 0.41, ground_slam: 0.25 },
      3: { ice_shards: 0.24, frost_breath: 0.46, ground_slam: 0.3 },
    },
    attackIntervalMultiplier: 1.12,
    shardCountBonus: 0,
    slamRepeats: 1,
    breathRepeats: 2,
    aggressionBias: 0.12,
    movementChaosBias: 0.12,
  },
};

// Module-level store — read by GameScene during preload
class RunConfigStore {
  setup: RunSetup = {
    arena: "winter_mbs",
    boss: "frost_colossus",
    weapon: "energy_rifle",
    tags: ["heavy_snow"],
  };
  assets: GeneratedAssets = {
    backgroundUrl: null,
    bossSplashUrl: null,
    characterUrl: null,
    phase3BossUrl: null,
    sourceAssetId: null,
    sourceAssetLabel: null,
    usingGenerated: false,
    palette: DEFAULT_PALETTE,
  };
  /** Live palette — read every frame by Boss + GameScene for dynamic colors */
  palette: GamePalette = DEFAULT_PALETTE;
  /** Free-text prompt used for image generation (persists for phase re-generation) */
  userPrompt: string = "";

  apply(setup: RunSetup, assets: GeneratedAssets, userPrompt = "") {
    this.setup = setup;
    this.assets = assets;
    this.palette = assets.palette ?? DEFAULT_PALETTE;
    this.userPrompt = userPrompt;
  }

  get weaponConfig(): WeaponConfig {
    return WEAPON_CONFIGS[this.setup.weapon];
  }

  get arenaConfig(): ArenaConfig {
    return ARENA_CONFIGS[this.setup.arena];
  }

  get bossConfig(): BossConfig {
    return BOSS_CONFIGS[this.setup.boss];
  }

  reset() {
    this.assets = { backgroundUrl: null, bossSplashUrl: null, characterUrl: null, usingGenerated: false, palette: DEFAULT_PALETTE };
    this.palette = DEFAULT_PALETTE;
  }
}

export const runConfig = new RunConfigStore();
