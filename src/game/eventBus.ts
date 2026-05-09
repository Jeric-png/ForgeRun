import Phaser from "phaser";

export type AttackType = "ice_shards" | "frost_breath" | "ground_slam";

export type HazardContactPayload = { type: AttackType; dodged: boolean };
export type DamageByTypePayload = { type: AttackType; amount: number };
export type NearMissPayload = { type: AttackType; distancePx: number };
export type GeneratedAssetsUpdatePayload = {
  backgroundUrl?: string | null;
  bossSplashUrl?: string | null;
  characterUrl?: string | null;
  usingGenerated?: boolean;
};

export type DirectorActionType =
  | "grant_shield"
  | "open_safe_zone"
  | "trigger_weak_point"
  | "mutate_arena"
  | "force_attack_chain"
  | "spawn_support";

export type DirectorActionPayload = {
  action: DirectorActionType;
  reason: string;
  confidence: number;
  source: "local" | "remote" | "fallback";
  playerRead: string;
  windowIndex: number;
  durationMs?: number;
  amount?: number;
  intensity?: number;
};

export const GameEvent = {
  PlayerHpChange: "player-hp-change",
  BossHpChange: "boss-hp-change",
  UltimateChargeChange: "ultimate-charge-change",
  GameOver: "game-over",
  Victory: "victory",
  BossDefeated: "boss-defeated",
  PlayerDefeated: "player-defeated",
  ShotFired: "shot-fired",
  ShotHit: "shot-hit",
  PlayerHit: "player-hit",
  DodgeAttempt: "dodge-attempt",
  DodgeSuccess: "dodge-success",
  PhaseChange: "phase-change",
  HazardContact: "hazard-contact",
  DamageByType: "damage-by-type",
  NearMiss: "near-miss",
  TelemetrySummary: "telemetry-summary",
  TelemetryReset: "telemetry-reset",
  AdaptationApplied: "adaptation-applied",
  DirectorActionIssued: "director-action-issued",
  PlayerShieldChange: "player-shield-change",
  BackgroundUpdated: "background-updated",
  GeneratedAssetsUpdated: "generated-assets-updated",
  CalibrationDone: "calibration-done",
} as const;

export type CalibrationResult = {
  shotsFired: number;
  shotsHit: number;
  dodgeAttempts: number;
  positionSamples: number[];
  durationMs: number;
  bossKilled: boolean;
};

export type GameEventName = (typeof GameEvent)[keyof typeof GameEvent];

class EventBus extends Phaser.Events.EventEmitter {}

export const eventBus = new EventBus();
