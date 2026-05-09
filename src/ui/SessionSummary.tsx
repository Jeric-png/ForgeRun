import { useMemo } from "react";
import { adaptation, AdaptationEvent } from "../game/adaptation";
import { AttackType } from "../game/eventBus";
import { TelemetrySummary, telemetry } from "../game/telemetry";

type Props = {
  result: "victory" | "gameover";
  survivalSeconds: number;
};

const ATTACK_LABEL: Record<AttackType, string> = {
  ice_shards: "Ice Shards",
  frost_breath: "Frost Breath",
  ground_slam: "Ground Slam",
};

const fmtParam = (key: string, value: number) => (key === "warningDurationMs" ? `${Math.round(value)} ms` : (Math.round(value * 100) / 100).toFixed(2));

function aggregate(summaries: TelemetrySummary[]) {
  const totals = {
    shotsFired: 0,
    shotsHit: 0,
    damageTaken: 0,
    dodgeWindows: 0,
    dodgeRateSum: 0,
    damageByType: { ice_shards: 0, frost_breath: 0, ground_slam: 0 } as Record<AttackType, number>,
  };

  for (const summary of summaries) {
    totals.shotsFired += summary.shotsFired;
    totals.shotsHit += summary.shotsHit;
    totals.damageTaken += summary.damageTaken;
    if (summary.dodgeSuccessRate > 0 || summary.damageTaken > 0) {
      totals.dodgeWindows += 1;
      totals.dodgeRateSum += summary.dodgeSuccessRate;
    }
    (Object.keys(totals.damageByType) as AttackType[]).forEach((type) => {
      totals.damageByType[type] += summary.damageByType[type] ?? 0;
    });
  }

  const overallAccuracy = totals.shotsFired > 0 ? totals.shotsHit / totals.shotsFired : 0;
  const avgDodgeRate = totals.dodgeWindows > 0 ? totals.dodgeRateSum / totals.dodgeWindows : 0;
  let mostFailed: AttackType | null = null;
  let max = 0;

  (Object.keys(totals.damageByType) as AttackType[]).forEach((type) => {
    if (totals.damageByType[type] > max) {
      max = totals.damageByType[type];
      mostFailed = type;
    }
  });

  return {
    shotsFired: totals.shotsFired,
    shotsHit: totals.shotsHit,
    overallAccuracy,
    avgDodgeRate,
    damageTaken: totals.damageTaken,
    damageByType: totals.damageByType,
    mostFailed,
  };
}

function diffEntries(event: AdaptationEvent): { key: string; before: number; after: number }[] {
  const keys = ["monsterAggression", "attackFrequency", "warningDurationMs", "projectileSpeed"] as const;
  return keys
    .map((key) => ({ key, before: event.before[key], after: event.after[key] }))
    .filter((entry) => entry.before !== entry.after);
}

export default function SessionSummary({ result, survivalSeconds }: Props) {
  const summaries = telemetry.getSummaries();
  const adaptations = adaptation.getAdaptations();
  const stats = useMemo(() => aggregate(summaries), [summaries]);
  const meaningful = adaptations.filter((entry) => entry.decision !== "maintain");

  return (
    <div className="border border-forge-outlineVariant bg-black/35 p-5 backdrop-blur">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Session Summary</div>
          <div className="mt-1 font-display text-3xl font-extrabold uppercase text-forge-primary">
            {result === "victory" ? "Target Neutralized" : "Hull Breached"}
          </div>
        </div>
        <div className="text-right">
          <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">Survival</div>
          <div className="mt-1 font-display text-3xl font-extrabold uppercase text-forge-primary">{survivalSeconds}s</div>
        </div>
      </div>

      <div className="mb-5 grid gap-3 md:grid-cols-4">
        <SummaryStat label="Accuracy" value={`${Math.round(stats.overallAccuracy * 100)}%`} hint={`${stats.shotsHit}/${stats.shotsFired} shots`} />
        <SummaryStat label="Dodge Rate" value={`${Math.round(stats.avgDodgeRate * 100)}%`} hint="window average" />
        <SummaryStat label="Damage Taken" value={`${stats.damageTaken}`} hint="total" />
        <SummaryStat label="Most Failed" value={stats.mostFailed ? ATTACK_LABEL[stats.mostFailed] : "None"} />
      </div>

      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <DamageBar label="Ice Shards" amount={stats.damageByType.ice_shards} max={Math.max(1, stats.damageTaken)} />
        <DamageBar label="Frost Breath" amount={stats.damageByType.frost_breath} max={Math.max(1, stats.damageTaken)} />
        <DamageBar label="Ground Slam" amount={stats.damageByType.ground_slam} max={Math.max(1, stats.damageTaken)} />
      </div>

      <div>
        <div className="mb-3 font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Adaption Labs Timeline</div>
        {meaningful.length === 0 ? (
          <div className="text-sm text-forge-onSurfaceVariant">
            The boss stayed inside its baseline envelope. No major mid-run escalation or easing was required.
          </div>
        ) : (
          <div className="space-y-3">
            {meaningful.map((event, index) => (
              <div key={index} className="border border-forge-outlineVariant bg-forge-low/60 p-3">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">
                    Window #{event.windowIndex} · {event.source === "remote" ? "Live" : event.source === "fallback" ? "Fallback" : "Local"}
                  </span>
                  <span className={`font-label text-[10px] uppercase tracking-[0.18em] ${event.decision === "increase" ? "text-forge-error" : "text-emerald-300"}`}>
                    {event.decision}
                  </span>
                </div>
                <div className="text-sm text-forge-onSurface">{event.reason}</div>
                {event.hint && <div className="mt-1 text-xs text-forge-onSurfaceVariant">{event.hint}</div>}
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {diffEntries(event).map((entry) => (
                    <div key={entry.key} className="flex items-center justify-between border border-forge-outlineVariant bg-black/20 px-2 py-2 text-xs">
                      <span className="text-forge-onSurfaceVariant">{entry.key}</span>
                      <span className="text-forge-onSurface">
                        {fmtParam(entry.key, entry.before)} → {fmtParam(entry.key, entry.after)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-forge-outlineVariant bg-forge-low/60 px-3 py-3">
      <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{label}</div>
      <div className="mt-1 font-display text-2xl font-extrabold uppercase text-forge-primary">{value}</div>
      {hint && <div className="mt-1 text-xs text-forge-onSurfaceVariant">{hint}</div>}
    </div>
  );
}

function DamageBar({ label, amount, max }: { label: string; amount: number; max: number }) {
  const pct = Math.min(100, Math.round((amount / max) * 100));
  return (
    <div className="border border-forge-outlineVariant bg-forge-low/60 px-3 py-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{label}</span>
        <span className="text-xs text-forge-onSurface">{amount}</span>
      </div>
      <div className="h-2 border border-forge-outlineVariant bg-black/25">
        <div className="h-full bg-forge-error" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
