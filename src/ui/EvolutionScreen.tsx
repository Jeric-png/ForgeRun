import ForgeFrame from "./ForgeFrame";
import SessionSummary from "./SessionSummary";
import { adaptation } from "../game/adaptation";
import { telemetry } from "../game/telemetry";

type Props = {
  result: "victory" | "gameover";
  survivalSeconds: number;
  generating: boolean;
  status: string;
  onEvolve: () => void;
  onMenu: () => void;
};

export default function EvolutionScreen({ result, survivalSeconds, generating, status, onEvolve, onMenu }: Props) {
  const summaries = telemetry.getSummaries();
  const latest = summaries[summaries.length - 1];
  const director = adaptation.getDirectorEvents();
  const lastDirector = director[director.length - 1];
  const adaptations = adaptation.getAdaptations().filter((event) => event.decision !== "maintain");

  return (
    <ForgeFrame
      active="deploy"
      title="Stage 2 Report"
      subtitle="Adaption Labs breakdown before Stage 3 evolution"
      headerBadge={generating ? "evolving" : "analysis ready"}
      sideStatus="STAGE_3_PENDING"
      compact
      rightSlot={<div className="forge-chip hidden lg:inline-flex">BOSS_EVOLUTION</div>}
    >
      <div className="mx-auto grid max-w-6xl gap-4 xl:grid-cols-[1.35fr_0.85fr]">
        <div className="space-y-4">
          <div className="border-l-4 border-forge-primaryContainer pl-5">
            <p className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">
              {result === "victory" ? "Stage 2 cleared" : "Stage 2 failed"}
            </p>
            <h2 className="mt-2 font-display text-4xl font-extrabold uppercase text-forge-primary md:text-5xl">
              Boss Evolution Brief
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-forge-onSurfaceVariant">
              Adaption Labs will use this run to create a fiercer Stage 3 boss form, then relaunch the fight with stronger
              pressure and an evolved boss visual.
            </p>
          </div>

          <SessionSummary result={result} survivalSeconds={survivalSeconds} />
        </div>

        <aside className="space-y-4">
          <div className="forge-panel-high p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">What It Learned</span>
              <span className="material-symbols-outlined text-forge-primaryFixed">psychology</span>
            </div>
            <div className="grid gap-3">
              <Readout label="Player Read" value={lastDirector?.playerRead ?? deriveRead(latest)} />
              <Readout label="Last Director Move" value={lastDirector ? lastDirector.action.replaceAll("_", " ") : "No director action"} />
              <Readout label="Difficulty Changes" value={`${adaptations.length}`} />
              <Readout label="Weapon Efficiency" value={latest ? `${Math.round(latest.weaponEfficiency * 100)}%` : "--"} />
              <Readout label="Corner Pressure" value={latest ? `${Math.round(latest.cornerPressure * 100)}%` : "--"} />
              <Readout label="Greed Damage" value={latest ? `${latest.damageWhileFiring}` : "--"} />
            </div>
          </div>

          <div className="forge-panel p-4">
            <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Stage 3 Mutation</div>
            <p className="mt-3 text-sm leading-6 text-forge-onSurfaceVariant">
              The next boss form keeps the same arena and character, but regenerates the boss art with more aggression,
              detail, corruption, and phase-three visual intensity.
            </p>
            <div className="mt-4 border border-forge-outlineVariant bg-black/30 p-3 text-sm text-forge-onSurfaceVariant">
              {status}
            </div>
          </div>

          <div className="grid gap-3">
            <button
              onClick={onEvolve}
              disabled={generating}
              className="forge-button-primary h-16 px-4 text-base font-black disabled:cursor-wait disabled:opacity-60"
            >
              {generating ? "Evolving Boss" : "Generate Stage 3 Boss"}
            </button>
            <button onClick={onMenu} disabled={generating} className="forge-button-secondary h-14 px-4 text-sm font-black disabled:opacity-50">
              Return to Menu
            </button>
          </div>
        </aside>
      </div>
    </ForgeFrame>
  );
}

function deriveRead(summary: ReturnType<typeof telemetry.getSummaries>[number] | undefined) {
  if (!summary) return "Collecting";
  if (summary.damageTaken >= 25) return "heavy damage";
  if (summary.weaponEfficiency >= 0.45 && summary.damageTaken <= 8) return "dominant pressure";
  if (summary.cornerPressure >= 0.35) return "corner pressure";
  if (summary.weaponEfficiency <= 0.22) return "low weapon efficiency";
  return "challenge zone";
}

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-forge-outlineVariant bg-black/25 px-3 py-3">
      <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{label}</div>
      <div className="mt-1 text-sm capitalize text-forge-onSurface">{value}</div>
    </div>
  );
}
