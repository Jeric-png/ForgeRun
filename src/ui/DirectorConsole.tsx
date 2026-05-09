import { useEffect, useState } from "react";
import { DirectorActionPayload, eventBus, GameEvent } from "../game/eventBus";
import { TelemetrySummary } from "../game/telemetry";

const ACTION_LABEL: Record<DirectorActionPayload["action"], string> = {
  grant_shield: "Grant Shield",
  open_safe_zone: "Open Safe Zone",
  trigger_weak_point: "Weak Point",
  mutate_arena: "Mutate Arena",
  force_attack_chain: "Attack Chain",
  spawn_support: "Support Burst",
};

export default function DirectorConsole() {
  const [lastAction, setLastAction] = useState<DirectorActionPayload | null>(null);
  const [latestSummary, setLatestSummary] = useState<TelemetrySummary | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const onAction = (payload: DirectorActionPayload) => setLastAction(payload);
    const onSummary = (summary: TelemetrySummary) => setLatestSummary(summary);
    const onReset = () => {
      setLastAction(null);
      setLatestSummary(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "d" || event.key === "D") setOpen((value) => !value);
    };

    eventBus.on(GameEvent.DirectorActionIssued, onAction);
    eventBus.on(GameEvent.TelemetrySummary, onSummary);
    eventBus.on(GameEvent.TelemetryReset, onReset);
    window.addEventListener("keydown", onKey);

    return () => {
      eventBus.off(GameEvent.DirectorActionIssued, onAction);
      eventBus.off(GameEvent.TelemetrySummary, onSummary);
      eventBus.off(GameEvent.TelemetryReset, onReset);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!open) {
    return (
      <div className="pointer-events-none absolute left-5 top-24 font-label text-[10px] uppercase tracking-[0.2em] text-forge-onSurfaceVariant md:left-6">
        Press D · Director
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute left-4 top-24 z-30 w-80 border border-forge-outlineVariant bg-black/80 p-4 text-forge-onSurface shadow-[0_0_18px_rgba(0,0,0,0.35)] backdrop-blur md:left-6">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-label text-[10px] uppercase tracking-[0.2em] text-forge-primaryFixed">Adaption Labs Director</span>
        <span className="text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">D hide</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Player Read" value={lastAction?.playerRead ?? readFromSummary(latestSummary)} wide />
        <Stat label="Source" value={lastAction ? sourceLabel(lastAction.source) : "Collecting"} />
        <Stat label="Confidence" value={lastAction ? `${Math.round(lastAction.confidence * 100)}%` : "--"} />
        <Stat label="Near Miss" value={latestSummary ? `${latestSummary.nearMisses}` : "--"} />
        <Stat label="Corner" value={latestSummary ? `${Math.round(latestSummary.cornerPressure * 100)}%` : "--"} />
        <Stat label="Efficiency" value={latestSummary ? `${Math.round(latestSummary.weaponEfficiency * 100)}%` : "--"} />
        <Stat label="Greed Dmg" value={latestSummary ? `${latestSummary.damageWhileFiring}` : "--"} />
      </div>

      <div className="mt-4 border-t border-forge-outlineVariant pt-3">
        <div className="mb-1 font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Last Director Action</div>
        {lastAction ? (
          <>
            <div className="font-display text-xl font-extrabold uppercase text-forge-primary">{ACTION_LABEL[lastAction.action]}</div>
            <div className="mt-1 text-sm leading-6 text-forge-onSurfaceVariant">{lastAction.reason}</div>
          </>
        ) : (
          <div className="text-sm leading-6 text-forge-onSurfaceVariant">Waiting for the next telemetry window.</div>
        )}
      </div>
    </div>
  );
}

function readFromSummary(summary: TelemetrySummary | null): string {
  if (!summary) return "Collecting telemetry";
  if (summary.damageTaken >= 25) return "heavy damage";
  if (summary.cornerPressure >= 0.35) return "cornered";
  if (summary.weaponEfficiency <= 0.22 && summary.shotsFired >= 5) return "low weapon efficiency";
  if (summary.dodgeSuccessRate >= 0.72 && summary.damageTaken <= 8) return "dominant avoidance";
  return "challenge zone";
}

function sourceLabel(source: DirectorActionPayload["source"]) {
  if (source === "remote") return "Live";
  if (source === "fallback") return "Fallback";
  return "Local";
}

function Stat({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`border border-forge-outlineVariant bg-forge-low/70 px-2 py-2 ${wide ? "col-span-2" : ""}`}>
      <div className="font-label text-[9px] uppercase tracking-[0.16em] text-forge-onSurfaceVariant">{label}</div>
      <div className="mt-1 text-sm text-forge-onSurface">{value}</div>
    </div>
  );
}
