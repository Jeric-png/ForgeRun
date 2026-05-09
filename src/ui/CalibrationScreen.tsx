import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import ForgeFrame from "./ForgeFrame";
import { GAME_HEIGHT, GAME_WIDTH } from "../game/constants";
import { CalibrationScene } from "../game/scenes/CalibrationScene";
import { CalibrationResult, eventBus, GameEvent } from "../game/eventBus";
import { loadProfile, PlayerProfile, saveProfile } from "../game/playerProfile";

type Phase = "intro" | "fighting" | "analyzing" | "done";

type Props = {
  onReady: (profile: PlayerProfile) => void;
  onSkip: () => void;
};

const PLAYSTYLE_LABELS: Record<PlayerProfile["playstyle"], { label: string; color: string; desc: string }> = {
  aggressive: { label: "Aggressive", color: "#ff8a47", desc: "High pressure detected. The boss opens tighter punish windows." },
  camper: { label: "Camper", color: "#b08cff", desc: "Low mobility detected. Arena pressure rises faster." },
  cautious: { label: "Cautious", color: "#6be5b1", desc: "Strong avoidance detected. Warning windows stay longer." },
  balanced: { label: "Balanced", color: "#74f5ff", desc: "Even profile detected. The encounter starts from baseline." },
};

const MIN_VALID_CALIBRATION_MS = 12_000;
const MIN_POSITION_SAMPLES = 5;

export default function CalibrationScreen({ onReady, onSkip }: Props) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [statusMsg, setStatusMsg] = useState("Preparing calibration route...");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const phaseRef = useRef<Phase>("intro");
  const analyzingRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    if (phase !== "fighting" || !containerRef.current || gameRef.current) return;

    gameRef.current = new Phaser.Game({
      type: Phaser.AUTO,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
      parent: containerRef.current,
      backgroundColor: "#04060f",
      pixelArt: true,
      physics: { default: "arcade", arcade: { gravity: { x: 0, y: 0 }, debug: false } },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [CalibrationScene],
    });

    return () => {
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, [phase]);

  useEffect(() => {
    const onDone = async (result: CalibrationResult) => {
      if (phaseRef.current !== "fighting" || analyzingRef.current) return;
      if (result.durationMs < MIN_VALID_CALIBRATION_MS || result.positionSamples.length < MIN_POSITION_SAMPLES) {
        console.warn("[calibration] ignored incomplete calibration result:", result);
        setStatusMsg("Calibration ended too quickly. Run it again for a full profile.");
        setPhase("intro");
        return;
      }

      analyzingRef.current = true;
      setPhase("analyzing");
      setStatusMsg("Running player analysis...");

      await new Promise((resolve) => setTimeout(resolve, 700));

      try {
        const res = await fetch("/api/calibrate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(result),
        });
        const data = (await res.json()) as { profile?: PlayerProfile };

        if (!data.profile) throw new Error("no profile returned");

        const fullProfile: PlayerProfile = {
          ...data.profile,
          calibratedAt: Date.now(),
          adaptionLabsDatasetId: null,
          fewShotExamples: null,
        };

        saveProfile(fullProfile);
        setProfile(fullProfile);
        setStatusMsg("Calibration ready.");
        setPhase("done");
      } catch (err) {
        console.warn("[calibration] analysis failed, using local fallback:", err);
        const fallback: PlayerProfile = {
          playstyle: "balanced",
          mobility: 0.5,
          accuracy: 0.4,
          avgX: 0.5,
          dodgeRate: 0.3,
          calibratedAt: Date.now(),
          adaptionLabsDatasetId: null,
          fewShotExamples: null,
        };
        saveProfile(fallback);
        setProfile(fallback);
        setStatusMsg("Remote analysis unavailable. Baseline profile loaded.");
        setPhase("done");
      } finally {
        analyzingRef.current = false;
      }
    };

    eventBus.on(GameEvent.CalibrationDone, onDone);
    return () => {
      eventBus.off(GameEvent.CalibrationDone, onDone);
    };
  }, []);

  if (phase === "fighting") {
    return (
      <div className="absolute inset-0 bg-black">
        <div ref={containerRef} className="h-full w-full" />
      </div>
    );
  }

  const existing = loadProfile();

  if (phase === "intro") {
    return (
      <ForgeFrame
        active="sync"
        title="Neural Sync"
        sideStatus="CALIBRATION_READY"
        compact
      >
        <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">

          {/* ── Center: visual + description ── */}
          <section className="forge-panel-high overflow-hidden">
            <div className="relative flex min-h-[30rem] flex-col items-center justify-center overflow-hidden border border-forge-outlineVariant bg-black/40">
              <div className="absolute inset-0 terminal-grid opacity-25" />
              <div className="absolute h-64 w-64 rotate-45 border-2 border-forge-primaryContainer/35" />
              <div className="absolute h-48 w-48 rotate-45 border border-forge-primary/60" />
              <div className="absolute h-32 w-32 rotate-45 border-2 border-forge-error/35" />
              <span
                className="material-symbols-outlined text-7xl text-forge-primaryContainer"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                psychology
              </span>
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/75 to-transparent p-8">
                <div className="flex items-center justify-between">
                  <span className="font-display text-2xl font-extrabold uppercase text-forge-primary">
                    Combat Calibration
                  </span>
                  <span className="forge-chip">15 SEC</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-forge-onSurfaceVariant">
                  Fight a warm-up round. How you move and shoot seeds the boss difficulty.
                </p>
              </div>
            </div>
          </section>

          {/* ── Right: actions ── */}
          <section className="flex flex-col gap-4">
            {existing && (
              <div className="forge-panel p-4">
                <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Last Profile</div>
                <div className="mt-2 font-display text-2xl font-extrabold uppercase text-forge-primary">
                  {PLAYSTYLE_LABELS[existing.playstyle].label}
                </div>
                <div className="mt-1 text-xs text-forge-onSurfaceVariant">
                  {new Date(existing.calibratedAt).toLocaleDateString()}
                </div>
              </div>
            )}

            <div className="forge-panel flex-1 p-4">
              <div className="grid h-full gap-3 content-end">
                <button onClick={() => setPhase("fighting")} className="forge-button-primary h-14 px-4 text-base font-black">
                  Start Calibration
                </button>
                {existing && (
                  <button onClick={() => onReady(existing)} className="forge-button-secondary h-14 px-4 text-base font-black">
                    Use Existing Profile
                  </button>
                )}
                <button onClick={onSkip} className="border border-forge-outlineVariant px-4 py-3 text-sm uppercase tracking-[0.18em] text-forge-onSurfaceVariant transition-colors hover:border-forge-primaryContainer hover:text-forge-primary">
                  Skip
                </button>
              </div>
            </div>
          </section>
        </div>
      </ForgeFrame>
    );
  }

  if (phase === "analyzing") {
    return (
      <ForgeFrame
        active="sync"
        title="Neural Sync"
        headerBadge="analyzing"
        sideStatus="PROFILE_PENDING"
      >
        <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center gap-6">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <div className="absolute inset-0 animate-spin border-2 border-forge-primaryContainer/50 border-t-transparent" />
            <div className="absolute inset-[18px] animate-spin border border-forge-primary/40 border-b-transparent [animation-direction:reverse] [animation-duration:2s]" />
            <span className="material-symbols-outlined text-6xl text-forge-primaryContainer">memory</span>
          </div>
          <div className="text-center">
            <div className="font-display text-4xl font-extrabold uppercase text-forge-primary">Analyzing</div>
            <p className="mt-3 text-sm leading-6 text-forge-onSurfaceVariant">{statusMsg}</p>
          </div>
          <div className="flex gap-2">
            {Array.from({ length: 16 }).map((_, idx) => (
              <div key={idx} className={`h-5 w-5 ${idx < 12 ? "bg-forge-primaryContainer" : "bg-forge-primaryContainer/20"}`} />
            ))}
          </div>
        </div>
      </ForgeFrame>
    );
  }

  if (phase === "done" && profile) {
    const meta = PLAYSTYLE_LABELS[profile.playstyle];
    return (
      <ForgeFrame
        active="sync"
        title="Neural Sync"
        headerBadge="profile ready"
        sideStatus="SYNC_LOCKED"
      >
        <div className="mx-auto grid max-w-4xl gap-4 lg:grid-cols-[1.2fr_0.9fr]">
          <div className="forge-panel-high p-6">
            <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Your Playstyle</div>
            <div className="mt-3 font-display text-5xl font-extrabold uppercase" style={{ color: meta.color }}>
              {meta.label}
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <InfoBox title="Accuracy" value={`${Math.round(profile.accuracy * 100)}%`} />
              <InfoBox title="Mobility" value={`${Math.round(profile.mobility * 100)}%`} />
              <InfoBox title="Dodge Rate" value={`${Math.round(profile.dodgeRate * 100)}%`} />
              <InfoBox title="Bias" value={profile.avgX < 0.35 ? "Left" : profile.avgX > 0.65 ? "Right" : "Center"} />
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-sm leading-6 text-forge-onSurfaceVariant">{meta.desc}</p>
            <button onClick={() => onReady(profile)} className="forge-button-primary h-16 w-full px-4 text-base font-black">
              Launch Round 2
            </button>
          </div>
        </div>
      </ForgeFrame>
    );
  }

  return null;
}

function InfoBox({ title, value }: { title: string; value: string }) {
  return (
    <div className="border border-forge-outlineVariant bg-black/25 px-3 py-3">
      <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{title}</div>
      <div className="mt-1 font-display text-xl font-extrabold uppercase text-forge-primary">{value}</div>
    </div>
  );
}
