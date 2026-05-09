import ForgeFrame from "./ForgeFrame";

type Props = { onStart: () => void };

const controls = [
  ["A / D", "Move"],
  ["Space", "Fire"],
  ["Shift", "Dodge"],
];

const feed = [
  { text: "DEPLOYMENT SHELL READY", accent: false },
  { text: "CALIBRATION ROUTE AVAILABLE", accent: true },
  { text: "ASSETS HOTSWAP LIVE", accent: false },
];

export default function StartScreen({ onStart }: Props) {
  return (
    <ForgeFrame active="deploy" title="Deployment" sideStatus="READY_FOR_SYNC">
      <div className="grid h-full gap-4 lg:grid-cols-[1.2fr_1.5fr_1fr]">

        {/* ── Left: brief ── */}
        <section className="forge-panel flex flex-col gap-5 p-5">
          <div className="dither-header flex h-8 items-center px-3">
            <span className="font-label text-[10px] uppercase tracking-[0.2em] text-forge-onPrimaryContainer">
              Mission Brief
            </span>
          </div>
          <p className="font-display text-3xl font-extrabold uppercase leading-tight text-forge-primary md:text-4xl">
            ForgeRun<br />Adaptive<br />Experience
          </p>
          <p className="text-sm leading-6 text-forge-onSurfaceVariant">
            The boss learns how you play. Every run is different.
          </p>
          <div className="mt-auto grid gap-2">
            <Stat label="Runtime" value="LIVE" />
            <Stat label="Director" value="ACTIVE" />
            <Stat label="Mode" value="BOSS LOOP" />
          </div>
        </section>

        {/* ── Center: visual + CTA ── */}
        <section className="forge-panel-high relative overflow-hidden p-4">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,242,255,0.22),_transparent_44%)]" />
          <div className="absolute inset-0 terminal-grid opacity-20" />
          <div className="relative flex h-full flex-col">
            <div className="mb-4">
              <div className="forge-chip">LIVE_RECON_FEED</div>
            </div>
            <div className="relative flex flex-1 items-center justify-center overflow-hidden border border-forge-outlineVariant bg-black/35">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,242,255,0.18),_transparent_38%)]" />
              <div className="absolute h-64 w-64 rotate-45 border-2 border-forge-primaryContainer/35 md:h-80 md:w-80" />
              <div className="absolute h-44 w-44 rotate-45 border border-forge-primary/40 md:h-56 md:w-56" />
              <div className="absolute h-24 w-24 rotate-45 border-2 border-forge-error/35 md:h-32 md:w-32" />
              <span
                className="material-symbols-outlined text-7xl text-forge-primaryContainer md:text-8xl"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                rocket_launch
              </span>
            </div>
            <button onClick={onStart} className="forge-button-primary mt-4 h-16 w-full text-lg font-black">
              Start Game
            </button>
          </div>
        </section>

        {/* ── Right: controls + feed ── */}
        <section className="flex flex-col gap-4">
          <div className="forge-panel p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Controls</span>
              <span className="material-symbols-outlined text-forge-primaryFixed">sports_esports</span>
            </div>
            <div className="space-y-1">
              {controls.map(([key, action]) => (
                <div key={key} className="flex items-center justify-between border-b border-forge-outlineVariant/70 py-2 last:border-b-0">
                  <span className="font-display text-sm uppercase text-forge-primary">{key}</span>
                  <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{action}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="forge-panel flex-1 p-4">
            <div className="mb-3 flex items-center gap-2">
              <div className="h-2 w-2 bg-forge-primaryContainer" />
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">System</span>
            </div>
            <div className="space-y-2 font-label text-[10px] uppercase tracking-[0.12em]">
              {feed.map((f) => (
                <p key={f.text} className={f.accent ? "text-forge-primaryFixed" : "text-forge-onSurfaceVariant"}>
                  {f.text}
                </p>
              ))}
            </div>
          </div>
        </section>

      </div>
    </ForgeFrame>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border border-forge-outlineVariant bg-black/25 px-3 py-2">
      <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{label}</span>
      <span className="font-display text-sm font-extrabold uppercase text-forge-primary">{value}</span>
    </div>
  );
}
