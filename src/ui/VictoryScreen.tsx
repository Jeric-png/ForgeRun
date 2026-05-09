import ForgeFrame from "./ForgeFrame";
import SessionSummary from "./SessionSummary";

type Props = {
  survivalSeconds: number;
  onRetry: () => void;
  onMenu: () => void;
};

export default function VictoryScreen({ survivalSeconds, onRetry, onMenu }: Props) {
  return (
    <ForgeFrame
      active="deploy"
      title="Deployment"
      subtitle="Encounter completed with adaptive combat data captured"
      headerBadge="combat clear"
      sideStatus="SESSION_COMPLETE"
      compact
    >
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 border-l-4 border-forge-primaryContainer pl-5">
          <p className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Victory</p>
          <h2 className="mt-2 font-display text-4xl font-extrabold uppercase text-forge-primary md:text-5xl">
            Target Neutralized
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-forge-onSurfaceVariant">
            The run held together. Below is the combat readout and the adaptation timeline that shaped the fight.
          </p>
        </div>

        <SessionSummary result="victory" survivalSeconds={survivalSeconds} />

        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={onRetry} className="forge-button-primary h-14 px-6 text-base font-black">
            Fight Again
          </button>
          <button onClick={onMenu} className="forge-button-secondary h-14 px-6 text-base font-black">
            Return to Menu
          </button>
        </div>
      </div>
    </ForgeFrame>
  );
}
