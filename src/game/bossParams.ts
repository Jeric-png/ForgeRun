import { ICE_SHARD } from "./constants";
import { DifficultyParams } from "./telemetry";

export const PARAM_RANGES: Record<keyof DifficultyParams, { min: number; max: number }> = {
  monsterAggression:     { min: 0.5,  max: 1.5  },
  attackFrequency:       { min: 0.7,  max: 1.4  },
  warningDurationMs:     { min: 800,  max: 2000 },
  projectileSpeed:       { min: 0.7,  max: 1.4  },
  bossMovementSpeed:     { min: 0.3,  max: 2.5  },
  projectileAngleSpread: { min: 0.0,  max: 0.55 },
  bossMovementChaos:     { min: 0.0,  max: 0.9  },
};

export const MAX_DELTA_RATIO = 0.15;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

class BossParamsState {
  monsterAggression     = 1.0;
  attackFrequency       = 1.0;
  warningDurationMs     = ICE_SHARD.warningDurationMs;
  projectileSpeed       = 1.0;
  bossMovementSpeed     = 1.0;
  projectileAngleSpread = 0.0;
  bossMovementChaos     = 0.0;

  reset() {
    this.monsterAggression     = 1.0;
    this.attackFrequency       = 1.0;
    this.warningDurationMs     = ICE_SHARD.warningDurationMs;
    this.projectileSpeed       = 1.0;
    this.bossMovementSpeed     = 1.0;
    this.projectileAngleSpread = 0.0;
    this.bossMovementChaos     = 0.0;
  }

  snapshot(): DifficultyParams {
    return {
      monsterAggression:     this.monsterAggression,
      attackFrequency:       this.attackFrequency,
      warningDurationMs:     this.warningDurationMs,
      projectileSpeed:       this.projectileSpeed,
      bossMovementSpeed:     this.bossMovementSpeed,
      projectileAngleSpread: this.projectileAngleSpread,
      bossMovementChaos:     this.bossMovementChaos,
    };
  }

  apply(adjustments: Partial<DifficultyParams>): { before: DifficultyParams; after: DifficultyParams } {
    const before = this.snapshot();
    (Object.keys(adjustments) as (keyof DifficultyParams)[]).forEach((key) => {
      const next = adjustments[key];
      if (typeof next !== "number" || Number.isNaN(next)) return;
      const range = PARAM_RANGES[key];
      const current = before[key];
      const maxStep = Math.max(current * MAX_DELTA_RATIO, key === "warningDurationMs" ? 0 : 0.15);
      const lowerBound = key === "warningDurationMs" ? current - 300 : current - maxStep;
      const upperBound = key === "warningDurationMs" ? current + 300 : current + maxStep;
      const bounded = clamp(next, lowerBound, upperBound);
      this[key] = clamp(bounded, range.min, range.max);
    });
    return { before, after: this.snapshot() };
  }
}

export const bossParams = new BossParamsState();
