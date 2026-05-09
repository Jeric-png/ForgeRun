import ForgeFrame from "./ForgeFrame";
import {
  ARENA_LABELS,
  BOSS_LABELS,
  GeneratedAssets,
  RunSetup,
} from "../game/runConfig";

type Props = {
  setup: RunSetup;
  assets: GeneratedAssets;
  status: string;
  generating: boolean;
  onDeploy: () => void;
  onRegenerate: () => void;
  onMenu: () => void;
};

export default function Stage3PreviewScreen({
  setup,
  assets,
  status,
  generating,
  onDeploy,
  onRegenerate,
  onMenu,
}: Props) {
  return (
    <ForgeFrame
      active="deploy"
      title="Stage 3 Preview"
      subtitle="Review the evolved boss before launching the adapted fight"
      headerBadge={generating ? "evolving" : "preview ready"}
      sideStatus="BOSS_EVOLVED"
      compact
      rightSlot={<div className="forge-chip hidden lg:inline-flex">PHASE_3_REVIEW</div>}
    >
      <div className="mx-auto grid max-w-6xl gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="forge-panel overflow-hidden">
          <div className="dither-header flex h-9 items-center justify-between px-4">
            <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onPrimaryContainer">
              EVOLVED_RUN_PACKAGE
            </span>
            <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onPrimaryContainer">
              REVIEW BEFORE DEPLOYMENT
            </span>
          </div>

          <div className="grid gap-4 p-4 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="grid gap-4">
              <PreviewCard title="Scene" label={ARENA_LABELS[setup.arena]} imageUrl={assets.backgroundUrl} />
              <PreviewCard title="Character" label="Run Operator" imageUrl={assets.characterUrl} />
            </div>
            <PreviewCard
              title="Stage 3 Boss"
              label={BOSS_LABELS[setup.boss]}
              imageUrl={assets.bossSplashUrl}
              large
            />
          </div>
        </section>

        <aside className="flex flex-col gap-4">
          <div className="forge-panel-high p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">
                Adaption Labs Output
              </span>
              <span className="material-symbols-outlined text-forge-primaryFixed">psychology</span>
            </div>
            <p className="text-sm leading-6 text-forge-onSurfaceVariant">
              If the evolved boss looks wrong, regenerate it before deployment. The arena, character, and learned Stage 3
              combat pressure are kept intact.
            </p>
            <div className="mt-4 border border-forge-outlineVariant bg-black/30 p-3 text-sm text-forge-onSurfaceVariant">
              {status}
            </div>
          </div>

          <div className="grid gap-3">
            <button
              onClick={onDeploy}
              disabled={generating}
              className="forge-button-primary h-16 px-4 text-base font-black disabled:cursor-wait disabled:opacity-60"
            >
              Deploy Stage 3
            </button>
            <button
              onClick={onRegenerate}
              disabled={generating}
              className="forge-button-secondary h-14 px-4 text-sm font-black disabled:cursor-wait disabled:opacity-50"
            >
              Regenerate Boss
            </button>
            <button onClick={onMenu} disabled={generating} className="h-12 border border-forge-outlineVariant text-sm font-black uppercase tracking-[0.18em] text-forge-onSurfaceVariant disabled:opacity-50">
              Return to Menu
            </button>
          </div>
        </aside>
      </div>
    </ForgeFrame>
  );
}

function PreviewCard({
  title,
  label,
  imageUrl,
  large,
}: {
  title: string;
  label: string;
  imageUrl: string | null;
  large?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden border border-forge-outlineVariant bg-black/40 ${large ? "min-h-[34rem]" : "min-h-[16rem]"}`}>
      {imageUrl ? (
        <img src={imageUrl} alt={title} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center terminal-grid">
          <div className="text-center">
            <span className="material-symbols-outlined text-6xl text-forge-primaryContainer">
              {title.toLowerCase().includes("character") ? "person" : "image"}
            </span>
            <div className="mt-3 font-display text-2xl font-extrabold uppercase text-forge-primary">Default Visual</div>
          </div>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
      <div className="absolute bottom-4 left-4 right-4">
        <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">{title}</div>
        <div className="mt-1 font-display text-2xl font-extrabold uppercase text-forge-primary">{label}</div>
      </div>
    </div>
  );
}
