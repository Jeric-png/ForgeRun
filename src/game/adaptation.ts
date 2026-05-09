import { DirectorActionPayload, DirectorActionType, eventBus, GameEvent } from "./eventBus";
import { TelemetrySummary, DifficultyParams } from "./telemetry";
import { bossParams } from "./bossParams";
import { loadProfile } from "./playerProfile";

export type AdaptationDecision = "increase" | "decrease" | "maintain";

export type AdaptationProposal = {
  decision: AdaptationDecision;
  reason: string;
  adjustments?: Partial<DifficultyParams>;
  hint?: string;
};

export type AdaptationEvent = {
  windowIndex: number;
  timestampMs: number;
  source: "local" | "remote" | "fallback";
  decision: AdaptationDecision;
  reason: string;
  before: DifficultyParams;
  after: DifficultyParams;
  hint?: string;
};

export type DirectorEvent = DirectorActionPayload & {
  timestampMs: number;
};

export function localDecide(summary: TelemetrySummary): AdaptationProposal {
  if (summary.windowIndex <= 1) {
    return { decision: "maintain", reason: "Calibrating — collecting first observations." };
  }

  const D    = summary.damageTaken;
  const A    = summary.accuracy;
  const Ds   = summary.dodgeSuccessRate;
  const mob  = summary.playerMobility;
  const dmgIce  = summary.damageByType.ice_shards ?? 0;
  const dmgSlam = summary.damageByType.ground_slam ?? 0;
  const p = summary.currentDifficultyParams;

  if (D >= 25) {
    return {
      decision: "decrease",
      reason: "Heavy damage in last window — easing pressure.",
      adjustments: {
        warningDurationMs: p.warningDurationMs + 220,
        projectileSpeed:   p.projectileSpeed   * 0.9,
        attackFrequency:   p.attackFrequency   * 0.92,
        monsterAggression: p.monsterAggression * 0.95,
        bossMovementSpeed: Math.max(0.3, p.bossMovementSpeed * 0.9),
        projectileAngleSpread: 0,
      },
      hint: "Use Shift to dash through attacks — you're invulnerable mid-dodge.",
    };
  }

  if (summary.mostFailedAttackType === "ice_shards" && dmgIce >= 18) {
    return {
      decision: "decrease",
      reason: "Repeated ice-shard hits — extending warnings, removing angle spread.",
      adjustments: {
        warningDurationMs: p.warningDurationMs + 200,
        projectileSpeed:   p.projectileSpeed   * 0.92,
        projectileAngleSpread: 0,
      },
      hint: "Watch the ground markers before the ice lands.",
    };
  }

  if (summary.mostFailedAttackType === "ground_slam" && dmgSlam >= 20) {
    return {
      decision: "decrease",
      reason: "Repeated shockwave hits — slowing slam waves.",
      adjustments: {
        projectileSpeed:  p.projectileSpeed * 0.9,
        bossMovementChaos: Math.max(0, p.bossMovementChaos - 0.1),
      },
      hint: "Time Shift with the shockwave for i-frames.",
    };
  }

  if (Ds >= 0.75 && D <= 8) {
    return {
      decision: "increase",
      reason: "Dodging consistently with minimal damage — escalating speed and chaos.",
      adjustments: {
        warningDurationMs:     p.warningDurationMs     - 180,
        projectileSpeed:       p.projectileSpeed       * 1.08,
        attackFrequency:       p.attackFrequency       * 1.08,
        monsterAggression:     p.monsterAggression     * 1.05,
        bossMovementSpeed:     Math.min(2.5, p.bossMovementSpeed * 1.1),
        projectileAngleSpread: Math.min(0.55, p.projectileAngleSpread + 0.07),
        bossMovementChaos:     Math.min(0.9, p.bossMovementChaos + 0.08),
      },
    };
  }

  if (A <= 0.2 && summary.shotsFired >= 4) {
    return {
      decision: "decrease",
      reason: "Low accuracy — slowing boss movement so you can aim.",
      adjustments: {
        monsterAggression: p.monsterAggression * 0.95,
        bossMovementSpeed: Math.max(0.3, p.bossMovementSpeed * 0.88),
        bossMovementChaos: Math.max(0, p.bossMovementChaos  * 0.8),
      },
    };
  }

  if (mob < 0.2 && D <= 10) {
    return {
      decision: "increase",
      reason: "Camper detected — increasing boss chaos to flush player out.",
      adjustments: {
        bossMovementChaos: Math.min(0.9, p.bossMovementChaos + 0.15),
        bossMovementSpeed: Math.min(2.5, p.bossMovementSpeed * 1.12),
        monsterAggression: Math.min(1.5, p.monsterAggression * 1.08),
      },
      hint: "Keep moving — the boss is hunting your position.",
    };
  }

  if (Ds <= 0.35 && D > 0) {
    return {
      decision: "decrease",
      reason: "Dodge success is low — extending warnings.",
      adjustments: { warningDurationMs: p.warningDurationMs + 180 },
    };
  }

  return { decision: "maintain", reason: "Player is in the challenge zone." };
}

class AdaptationService {
  private adaptations: AdaptationEvent[] = [];
  private directorEvents: DirectorEvent[] = [];
  private boundOnSummary?: (s: TelemetrySummary) => void;
  private remoteEnabled = true;
  private remoteTimeoutMs = 5000;

  startRun() {
    bossParams.reset();
    this.adaptations = [];
    this.directorEvents = [];
    this.remoteEnabled = true;

    if (this.boundOnSummary) {
      eventBus.off(GameEvent.TelemetrySummary, this.boundOnSummary);
    }
    this.boundOnSummary = (s: TelemetrySummary) => {
      void this.handleSummary(s);
    };
    eventBus.on(GameEvent.TelemetrySummary, this.boundOnSummary);
  }

  endRun() {
    if (this.boundOnSummary) {
      eventBus.off(GameEvent.TelemetrySummary, this.boundOnSummary);
      this.boundOnSummary = undefined;
    }
  }

  getAdaptations(): AdaptationEvent[] {
    return [...this.adaptations];
  }

  getDirectorEvents(): DirectorEvent[] {
    return [...this.directorEvents];
  }

  private async handleSummary(summary: TelemetrySummary) {
    if (this.remoteEnabled) {
      try {
        const remote = await this.fetchRemote(summary);
        this.applyProposal(remote, summary, "remote");
        this.applyDirectorAction(summary, remote, "remote");
        return;
      } catch (err) {
        console.warn("[adaptation] remote failed, falling back to local rules:", (err as Error).message);
      }
    }
    const local = localDecide(summary);
    this.applyProposal(local, summary, "fallback");
    this.applyDirectorAction(summary, local, "fallback");
  }

  private async fetchRemote(summary: TelemetrySummary): Promise<AdaptationProposal> {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), this.remoteTimeoutMs);

    // Attach Adaption Labs context if available
    const profile = loadProfile();
    const playerProfile = profile
      ? {
          playstyle: profile.playstyle,
          mobility:  profile.mobility,
          accuracy:  profile.accuracy,
          avgX:      profile.avgX,
          dodgeRate: profile.dodgeRate,
        }
      : undefined;
    const fewShotExamples = profile?.fewShotExamples
      ? (() => { try { return JSON.parse(profile.fewShotExamples!); } catch { return undefined; } })()
      : undefined;

    try {
      const res = await fetch("/api/adapt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ summary, playerProfile, fewShotExamples }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`status_${res.status}`);
      const data = (await res.json()) as { proposal?: AdaptationProposal };
      if (!data.proposal || !data.proposal.decision) throw new Error("invalid_proposal");
      return data.proposal;
    } finally {
      window.clearTimeout(timer);
    }
  }

  applyProposal(proposal: AdaptationProposal, summary: TelemetrySummary, source: AdaptationEvent["source"]) {
    if (proposal.decision === "maintain" || !proposal.adjustments) {
      const snapshot = bossParams.snapshot();
      const evt: AdaptationEvent = {
        windowIndex: summary.windowIndex,
        timestampMs: Date.now(),
        source,
        decision: "maintain",
        reason: proposal.reason,
        before: snapshot,
        after: snapshot,
        hint: proposal.hint,
      };
      this.adaptations.push(evt);
      eventBus.emit(GameEvent.AdaptationApplied, evt);
      return;
    }

    const { before, after } = bossParams.apply(proposal.adjustments);
    const evt: AdaptationEvent = {
      windowIndex: summary.windowIndex,
      timestampMs: Date.now(),
      source,
      decision: proposal.decision,
      reason: proposal.reason,
      before,
      after,
      hint: proposal.hint,
    };
    this.adaptations.push(evt);
    eventBus.emit(GameEvent.AdaptationApplied, evt);
  }

  private applyDirectorAction(summary: TelemetrySummary, proposal: AdaptationProposal, source: DirectorEvent["source"]) {
    const action = this.pickDirectorAction(summary, proposal);
    if (!action) return;

    const event: DirectorEvent = {
      ...action,
      timestampMs: Date.now(),
      source,
      windowIndex: summary.windowIndex,
    };
    this.directorEvents.push(event);
    eventBus.emit(GameEvent.DirectorActionIssued, event);
  }

  private pickDirectorAction(
    summary: TelemetrySummary,
    proposal: AdaptationProposal
  ): Omit<DirectorEvent, "timestampMs" | "source" | "windowIndex"> | null {
    if (summary.windowIndex <= 1) return null;

    const hpLow = summary.playerHealthPercent <= 42;
    const heavyDamage = summary.damageTaken >= 25;
    const trapped = summary.cornerPressure >= 0.35;
    const inefficient = summary.weaponEfficiency <= 0.22 && summary.shotsFired >= 5;
    const dominating = summary.dodgeSuccessRate >= 0.72 && summary.damageTaken <= 8 && summary.weaponEfficiency >= 0.45;
    const greedy = summary.damageWhileFiring >= 12;

    const read = [
      hpLow ? "low hull" : null,
      heavyDamage ? "heavy damage" : null,
      trapped ? "cornered" : null,
      inefficient ? "low weapon efficiency" : null,
      dominating ? "dominant avoidance" : null,
      greedy ? "greed damage" : null,
      !hpLow && !heavyDamage && !trapped && !inefficient && !dominating && !greedy ? "challenge zone" : null,
    ].filter(Boolean).join(" / ");

    const make = (
      action: DirectorActionType,
      reason: string,
      confidence: number,
      extra: Partial<DirectorActionPayload> = {}
    ): Omit<DirectorEvent, "timestampMs" | "source" | "windowIndex"> => ({
      action,
      reason,
      confidence,
      playerRead: read,
      ...extra,
    });

    if (heavyDamage || hpLow) {
      return make(
        hpLow ? "grant_shield" : "open_safe_zone",
        hpLow ? "Player hull is low; granting a recovery shield." : "Damage spike detected; opening a temporary safe route.",
        hpLow ? 0.86 : 0.78,
        hpLow ? { amount: 30, durationMs: 8500 } : { durationMs: 6500 }
      );
    }

    if (trapped) {
      return make("open_safe_zone", "Player is spending too much time near arena edges; opening a center reset zone.", 0.72, {
        durationMs: 6000,
      });
    }

    if (inefficient) {
      return make("trigger_weak_point", "Low weapon efficiency detected; exposing a weak point window.", 0.74, {
        durationMs: 5200,
        amount: 1.8,
      });
    }

    if (proposal.decision === "increase" && dominating) {
      return make("force_attack_chain", "Player is avoiding cleanly; queuing an attack chain.", 0.8, {
        intensity: 1.25,
        durationMs: 4500,
      });
    }

    if (summary.playerMobility < 0.18 && summary.damageTaken <= 10) {
      return make("mutate_arena", "Stationary pattern detected; mutating cover layout to change positioning.", 0.68, {
        amount: 1,
        durationMs: 9000,
      });
    }

    if (summary.nearMisses >= 4 && summary.damageTaken <= 6) {
      return make("spawn_support", "Multiple near misses with low damage; adding support pressure.", 0.64, {
        intensity: 1,
        durationMs: 5000,
      });
    }

    return null;
  }
}

export const adaptation = new AdaptationService();
