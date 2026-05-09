import { eventBus, GameEvent, AttackType, HazardContactPayload, DamageByTypePayload, NearMissPayload } from "./eventBus";
import { ICE_SHARD, PLAYER } from "./constants";
import { runConfig } from "./runConfig";

export type DifficultyParams = {
  monsterAggression: number;
  attackFrequency: number;
  warningDurationMs: number;
  projectileSpeed: number;
  /** Multiplier on boss lateral movement velocity (0.3–2.5, default 1.0) */
  bossMovementSpeed: number;
  /** Max radian spread for ice-shard angle (0 = straight down, 0.55 = ~31° fan, default 0) */
  projectileAngleSpread: number;
  /** How erratically the boss picks movement targets (0 = smooth, 0.9 = frantic, default 0) */
  bossMovementChaos: number;
};

export type TelemetrySummary = {
  sessionId: string;
  windowSeconds: number;
  windowIndex: number;
  timestampMs: number;
  currentPhase: 1 | 2 | 3;
  playerHealthPercent: number;
  monsterHealthPercent: number;
  accuracy: number;
  dodgeSuccessRate: number;
  damageTaken: number;
  shotsFired: number;
  shotsHit: number;
  damageByType: Record<AttackType, number>;
  mostFailedAttackType: AttackType | null;
  retryCount: number;
  currentDifficultyParams: DifficultyParams;
  /** Normalised 0–1: 0 = hugging the left wall, 0.5 = centre, 1 = right wall */
  playerAverageX: number;
  /** Normalised 0–1: 0 = completely stationary, 1 = maximum movement across the arena */
  playerMobility: number;
  nearMisses: number;
  /** Normalised 0-1: time sampled within 8% of either arena edge */
  cornerPressure: number;
  /** Damage taken within one second of firing, a greed / overcommit signal */
  damageWhileFiring: number;
  /** Combined combat output score from accuracy and hit volume */
  weaponEfficiency: number;
  /** Human-readable range read based on playerAverageX */
  preferredRange: "left" | "center" | "right";
};

const DEFAULT_DIFFICULTY: DifficultyParams = {
  monsterAggression: 1.0,
  attackFrequency: 1.0,
  warningDurationMs: ICE_SHARD.warningDurationMs,
  projectileSpeed: 1.0,
  bossMovementSpeed: 1.0,
  projectileAngleSpread: 0.0,
  bossMovementChaos: 0.0,
};

class TelemetryService {
  private sessionId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  private retryCount = 0;
  private windowSeconds = 15;
  private timer: number | null = null;
  private windowIndex = 0;

  private shotsFired = 0;
  private shotsHit = 0;
  private damageTaken = 0;
  private damageWhileFiring = 0;
  private lastShotAt = 0;
  private nearMisses = 0;
  private dodgeSuccess = 0;
  private dodgeFail = 0;
  private damageByType: Record<AttackType, number> = {
    ice_shards: 0,
    frost_breath: 0,
    ground_slam: 0,
  };

  private currentPhase: 1 | 2 | 3 = 1;
  private playerHpPct = 1;
  private bossHpPct = 1;

  /** Position sampling for movement analytics */
  private positionSamples: number[] = [];
  private positionSampler: number | null = null;
  private playerPositionProvider: () => number = () => {
    const arena = runConfig.arenaConfig;
    return arena.leftBound + (arena.rightBound - arena.leftBound) / 2;
  };

  private summaries: TelemetrySummary[] = [];
  private difficultyProvider: () => DifficultyParams = () => ({ ...DEFAULT_DIFFICULTY });

  constructor() {
    this.bind();
  }

  setDifficultyProvider(provider: () => DifficultyParams) {
    this.difficultyProvider = provider;
  }

  /** Called by GameScene so telemetry can sample player X each tick */
  setPlayerPositionProvider(provider: () => number) {
    this.playerPositionProvider = provider;
  }

  private bind() {
    eventBus.on(GameEvent.ShotFired, () => {
      this.shotsFired++;
      this.lastShotAt = Date.now();
    });
    eventBus.on(GameEvent.ShotHit, () => {
      this.shotsHit++;
    });
    eventBus.on(GameEvent.PlayerHit, (amount: number) => {
      this.damageTaken += amount;
      if (Date.now() - this.lastShotAt < 1000) {
        this.damageWhileFiring += amount;
      }
    });
    eventBus.on(GameEvent.HazardContact, (p: HazardContactPayload) => {
      if (p.type === "frost_breath") return;
      if (p.dodged) this.dodgeSuccess++;
      else this.dodgeFail++;
    });
    eventBus.on(GameEvent.DamageByType, (p: DamageByTypePayload) => {
      this.damageByType[p.type] = (this.damageByType[p.type] ?? 0) + p.amount;
    });
    eventBus.on(GameEvent.NearMiss, (_p: NearMissPayload) => {
      this.nearMisses++;
    });
    eventBus.on(GameEvent.PhaseChange, (p: 1 | 2 | 3) => {
      this.currentPhase = p;
    });
    eventBus.on(GameEvent.BossHpChange, (pct: number) => {
      this.bossHpPct = pct;
    });
    eventBus.on(GameEvent.PlayerHpChange, (hp: number) => {
      this.playerHpPct = hp / PLAYER.maxHp;
    });
  }

  startRun() {
    this.resetWindow();
    this.summaries = [];
    this.windowIndex = 0;
    this.currentPhase = 1;
    this.playerHpPct = 1;
    this.bossHpPct = 1;
    if (this.timer != null) window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.flush(), this.windowSeconds * 1000);
    // Sample player position every 400 ms for movement analytics
    if (this.positionSampler != null) window.clearInterval(this.positionSampler);
    this.positionSampler = window.setInterval(() => {
      this.positionSamples.push(this.playerPositionProvider());
    }, 400);
    eventBus.emit(GameEvent.TelemetryReset);
  }

  endRun() {
    if (this.timer != null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.positionSampler != null) {
      window.clearInterval(this.positionSampler);
      this.positionSampler = null;
    }
    this.flush();
    this.retryCount++;
  }

  getSummaries(): TelemetrySummary[] {
    return [...this.summaries];
  }

  getRetryCount(): number {
    return this.retryCount;
  }

  private resetWindow() {
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.damageTaken = 0;
    this.damageWhileFiring = 0;
    this.nearMisses = 0;
    this.dodgeSuccess = 0;
    this.dodgeFail = 0;
    this.damageByType = { ice_shards: 0, frost_breath: 0, ground_slam: 0 };
    this.positionSamples = [];
  }

  private computeMovementStats(): { playerAverageX: number; playerMobility: number; cornerPressure: number; preferredRange: "left" | "center" | "right" } {
    const samples = this.positionSamples;
    const { leftBound, rightBound } = runConfig.arenaConfig;
    const arenaWidth = rightBound - leftBound;

    if (samples.length === 0) {
      return { playerAverageX: 0.5, playerMobility: 0, cornerPressure: 0, preferredRange: "center" };
    }

    // Normalised average position (0 = left wall, 1 = right wall)
    const avg = samples.reduce((s, x) => s + x, 0) / samples.length;
    const playerAverageX = Math.max(0, Math.min(1,
      (avg - leftBound) / arenaWidth
    ));

    // Mobility: total absolute movement / (arenaWidth * samples), capped at 1
    let totalMove = 0;
    for (let i = 1; i < samples.length; i++) {
      totalMove += Math.abs(samples[i] - samples[i - 1]);
    }
    const playerMobility = Math.min(1, totalMove / (arenaWidth * Math.max(1, samples.length - 1)));
    const cornerSamples = samples.filter((x) => {
      const norm = (x - leftBound) / arenaWidth;
      return norm <= 0.08 || norm >= 0.92;
    }).length;
    const cornerPressure = samples.length > 0 ? cornerSamples / samples.length : 0;
    const preferredRange = playerAverageX < 0.35 ? "left" : playerAverageX > 0.65 ? "right" : "center";

    return {
      playerAverageX: Number(playerAverageX.toFixed(2)),
      playerMobility: Number(playerMobility.toFixed(2)),
      cornerPressure: Number(cornerPressure.toFixed(2)),
      preferredRange,
    };
  }

  private flush() {
    const totalDodges = this.dodgeSuccess + this.dodgeFail;
    const accuracy = this.shotsFired > 0 ? this.shotsHit / this.shotsFired : 0;
    const dodgeSuccessRate = totalDodges > 0 ? this.dodgeSuccess / totalDodges : 0;

    let mostFailed: AttackType | null = null;
    let max = 0;
    (Object.keys(this.damageByType) as AttackType[]).forEach((t) => {
      if (this.damageByType[t] > max) {
        max = this.damageByType[t];
        mostFailed = t;
      }
    });

    const { playerAverageX, playerMobility, cornerPressure, preferredRange } = this.computeMovementStats();
    const hitVolume = Math.min(1, this.shotsHit / 8);
    const weaponEfficiency = Number((accuracy * 0.7 + hitVolume * 0.3).toFixed(2));

    this.windowIndex += 1;
    const summary: TelemetrySummary = {
      sessionId: this.sessionId,
      windowSeconds: this.windowSeconds,
      windowIndex: this.windowIndex,
      timestampMs: Date.now(),
      currentPhase: this.currentPhase,
      playerHealthPercent: Math.round(this.playerHpPct * 100),
      monsterHealthPercent: Math.round(this.bossHpPct * 100),
      accuracy: Number(accuracy.toFixed(2)),
      dodgeSuccessRate: Number(dodgeSuccessRate.toFixed(2)),
      damageTaken: this.damageTaken,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      damageByType: { ...this.damageByType },
      mostFailedAttackType: mostFailed,
      retryCount: this.retryCount,
      currentDifficultyParams: this.difficultyProvider(),
      playerAverageX,
      playerMobility,
      nearMisses: this.nearMisses,
      cornerPressure,
      damageWhileFiring: this.damageWhileFiring,
      weaponEfficiency,
      preferredRange,
    };

    this.summaries.push(summary);
    eventBus.emit(GameEvent.TelemetrySummary, summary);
    this.resetWindow();
  }
}

export const telemetry = new TelemetryService();
