import { useEffect, useState } from "react";
import { eventBus, GameEvent } from "../game/eventBus";
import { TelemetrySummary } from "../game/telemetry";
import type { AdaptationEvent } from "../game/adaptation";

export default function TelemetryPanel() {
  const [open, setOpen] = useState(false);
  const [summaries, setSummaries] = useState<TelemetrySummary[]>([]);
  const [lastAdapt, setLastAdapt] = useState<AdaptationEvent | null>(null);

  useEffect(() => {
    const onSummary = (summary: TelemetrySummary) => setSummaries((prev) => [...prev, summary].slice(-6));
    const onReset = () => {
      setSummaries([]);
      setLastAdapt(null);
    };
    const onAdapt = (event: AdaptationEvent) => setLastAdapt(event);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "t" || event.key === "T") setOpen((value) => !value);
    };

    eventBus.on(GameEvent.TelemetrySummary, onSummary);
    eventBus.on(GameEvent.TelemetryReset, onReset);
    eventBus.on(GameEvent.AdaptationApplied, onAdapt);
    window.addEventListener("keydown", onKey);

    return () => {
      eventBus.off(GameEvent.TelemetrySummary, onSummary);
      eventBus.off(GameEvent.TelemetryReset, onReset);
      eventBus.off(GameEvent.AdaptationApplied, onAdapt);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!open) {
    return (
      <div className="pointer-events-none absolute right-5 top-24 font-label text-[10px] uppercase tracking-[0.2em] text-forge-onSurfaceVariant md:right-6 md:top-24">
        Press T · Telemetry
      </div>
    );
  }

  const latest = summaries[summaries.length - 1];

  return (
    <div className="absolute right-4 top-24 z-30 w-80 border border-forge-outlineVariant bg-black/80 p-4 text-forge-onSurface shadow-[0_0_18px_rgba(0,0,0,0.35)] backdrop-blur md:right-6">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-label text-[10px] uppercase tracking-[0.2em] text-forge-primaryFixed">Telemetry Window</span>
        <span className="text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">T to hide</span>
      </div>

      {!latest && <div className="text-sm text-forge-onSurfaceVariant">Collecting first telemetry window...</div>}

      {latest && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <Stat label="Window" value={`#${latest.windowIndex}`} />
          <Stat label="Phase" value={`${latest.currentPhase}`} />
          <Stat label="Player HP" value={`${latest.playerHealthPercent}%`} />
          <Stat label="Boss HP" value={`${latest.monsterHealthPercent}%`} />
          <Stat label="Accuracy" value={`${Math.round(latest.accuracy * 100)}%`} />
          <Stat label="Dodge" value={`${Math.round(latest.dodgeSuccessRate * 100)}%`} />
          <Stat label="Mobility" value={`${Math.round(latest.playerMobility * 100)}%`} />
          <Stat label="Range Bias" value={`${Math.round(latest.playerAverageX * 100)}%`} />
        </div>
      )}

      {lastAdapt && (
        <div className="mt-4 border-t border-forge-outlineVariant pt-3">
          <div className="mb-1 font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Last Adaptation</div>
          <div className="text-sm text-forge-onSurface">{lastAdapt.reason}</div>
          {lastAdapt.hint && <div className="mt-1 text-xs text-forge-onSurfaceVariant">{lastAdapt.hint}</div>}
        </div>
      )}

      {summaries.length > 1 && (
        <div className="mt-4 border-t border-forge-outlineVariant pt-3">
          <div className="mb-2 font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Window Timeline</div>
          <div className="flex gap-1">
            {summaries.map((summary) => (
              <div key={summary.windowIndex} className="relative h-8 flex-1 overflow-hidden border border-forge-outlineVariant bg-forge-low">
                <div
                  className="absolute bottom-0 left-0 right-0 bg-forge-primaryContainer"
                  style={{ height: `${Math.max(10, Math.round(summary.accuracy * 100))}%` }}
                />
                <div
                  className="absolute left-0 right-0 top-0 bg-forge-error/70"
                  style={{ height: `${Math.min(45, Math.round(summary.damageTaken / 2))}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-forge-outlineVariant bg-forge-low/70 px-2 py-2">
      <div className="font-label text-[9px] uppercase tracking-[0.16em] text-forge-onSurfaceVariant">{label}</div>
      <div className="mt-1 text-sm text-forge-onSurface">{value}</div>
    </div>
  );
}
