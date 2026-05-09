import { useEffect, useRef, useState } from "react";
import { RunSetup, GeneratedAssets, GamePalette, DEFAULT_PALETTE } from "../game/runConfig";
import { ensureCharacterAsset, rememberCharacterAsset } from "../game/characterAssets";

type Step =
  | "generating_background"
  | "generating_boss"
  | "generating_character"
  | "done"
  | "error";

type Props = {
  setup: RunSetup;
  promptOverride: string;
  onReady: (assets: GeneratedAssets) => void;
  onFallback: () => void;
};

export default function AssetLoadingScreen({
  setup,
  promptOverride,
  onReady,
  onFallback,
}: Props) {
  const [step, setStep] = useState<Step>("generating_background");
  const [bgUrl, setBgUrl] = useState<string | null>(null);
  const [charUrl, setCharUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const calledRef = useRef(false);
  const startRef = useRef(Date.now());

  useEffect(() => {
    const timer = setInterval(
      () => setElapsed(Math.round((Date.now() - startRef.current) / 1000)),
      1000
    );
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (calledRef.current) return;
    calledRef.current = true;

    async function run() {
      try {
        const body = {
          ...setup,
          userPrompt: promptOverride || undefined,
          target: "all",
        };

        const res = await fetch("/api/generate-assets", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!res.ok || !res.body) throw new Error(`server_${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let collectedBg: string | null = null;
        let collectedBoss: string | null = null;
        let collectedChar: string | null = null;
        let collectedPalette: GamePalette = DEFAULT_PALETTE;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });

          const lines = buf.split("\n");
          buf = lines.pop() ?? "";

          let event = "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              event = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = JSON.parse(line.slice(6)) as Record<string, string>;

              if (event === "status") {
                setStep(data.step as Step);
              } else if (event === "progress") {
                if (data.backgroundUrl) {
                  collectedBg = data.backgroundUrl;
                  setBgUrl(data.backgroundUrl);
                }
                if (data.characterUrl) {
                  collectedChar = data.characterUrl;
                  rememberCharacterAsset(collectedChar);
                  setCharUrl(data.characterUrl);
                }
                if (data.bossSplashUrl) {
                  collectedBoss = data.bossSplashUrl;
                }
              } else if (event === "done") {
                collectedBg   = (data as Record<string, string>).backgroundUrl ?? collectedBg;
                collectedBoss = (data as Record<string, string>).bossSplashUrl ?? collectedBoss;
                collectedChar = (data as Record<string, string>).characterUrl ?? collectedChar;
                // Merge server palette over defaults — any missing key falls back to DEFAULT_PALETTE
                const serverPalette = (data as Record<string, unknown>).palette as Partial<GamePalette> | undefined;
                if (serverPalette && typeof serverPalette === "object") {
                  collectedPalette = { ...DEFAULT_PALETTE, ...serverPalette } as GamePalette;
                }
                setStep("done");
                onReady(ensureCharacterAsset({
                  backgroundUrl: collectedBg,
                  bossSplashUrl: collectedBoss,
                  characterUrl: collectedChar,
                  usingGenerated: Boolean(collectedBg || collectedBoss || collectedChar),
                  palette: collectedPalette,
                }));
              } else if (event === "error") {
                throw new Error(data.message ?? "unknown_error");
              }
              event = "";
            }
          }
        }
      } catch (err) {
        setErrorMsg((err as Error).message);
        setStep("error");
      }
    }

    void run();
  }, [setup, promptOverride, onReady]);

  const stepIndex: Record<Step, number> = {
    generating_background: 0,
    generating_boss: 1,
    generating_character: 2,
    done: 3,
    error: 0,
  };
  const current = stepIndex[step];

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(58,146,255,0.12),_transparent_60%)] pointer-events-none" />

      <div className="relative max-w-lg w-full">
        <p className="font-display uppercase tracking-[0.4em] text-frost-200/70 text-xs mb-2">
          Generating Your Arena · Pixel Art Style
        </p>
        <h2 className="font-display text-3xl font-bold text-frost-50 mb-5">
          {step === "done"
            ? "Assets Ready"
            : step === "error"
            ? "Generation Failed"
            : "Building the world…"}
        </h2>

        {promptOverride && (
          <p className="text-frost-100/55 italic text-sm mb-5 max-w-md mx-auto">
            "{promptOverride.slice(0, 100)}{promptOverride.length > 100 ? "…" : ""}"
          </p>
        )}

        {step !== "error" && (
          <div className="space-y-3 mb-6">
            <ProgressRow
              label="Scene Background"
              done={current >= 1 || step === "done"}
              active={step === "generating_background"}
            />
            <ProgressRow
              label="Boss Sprite"
              done={current >= 2 || step === "done"}
              active={step === "generating_boss"}
            />
            <ProgressRow
              label="Player Character"
              done={step === "done"}
              active={step === "generating_character"}
            />
          </div>
        )}

        {/* Preview row — background + character side by side */}
        {(bgUrl || charUrl) && step !== "error" && (
          <div className="flex gap-3 mb-5">
            {bgUrl && (
              <div className="flex-1 rounded-md overflow-hidden border border-frost-400/30 aspect-video">
                <img src={bgUrl} alt="Background preview" className="w-full h-full object-cover" style={{ imageRendering: "pixelated" }} />
              </div>
            )}
            {charUrl && (
              <div className="w-28 rounded-md overflow-hidden border border-frost-400/30 flex items-center justify-center bg-frost-900/40">
                <img src={charUrl} alt="Character preview" className="w-full object-contain max-h-36 p-1" style={{ imageRendering: "pixelated" }} />
              </div>
            )}
          </div>
        )}

        {step === "error" && (
          <div className="mb-5 space-y-3">
            <p className="text-rose-300/90 text-sm">
              {errorMsg ?? "Something went wrong generating the assets."}
            </p>
            <button
              onClick={onFallback}
              className="rounded-md bg-frost-500 hover:bg-frost-400 px-6 py-2.5 font-display font-semibold uppercase tracking-widest text-white"
            >
              Play with Default Visuals
            </button>
          </div>
        )}

        {step !== "error" && step !== "done" && (
          <div className="text-frost-200/45 text-xs">
            {elapsed}s elapsed · ~45–75 seconds for 3 assets
          </div>
        )}
      </div>
    </div>
  );
}

function ProgressRow({
  label,
  done,
  active,
}: {
  label: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={
          "w-4 h-4 rounded-full border flex-shrink-0 flex items-center justify-center text-[10px] transition-all " +
          (done
            ? "border-emerald-400 bg-emerald-400/20 text-emerald-300"
            : active
            ? "border-frost-300 bg-frost-500/20 text-frost-200"
            : "border-frost-400/30 text-frost-400/30")
        }
      >
        {done ? "✓" : active ? "·" : "○"}
      </div>
      <div className="flex-1 text-left">
        <div
          className={`text-sm ${
            done ? "text-frost-50" : active ? "text-frost-100" : "text-frost-200/40"
          }`}
        >
          {label}
        </div>
        {active && (
          <div className="h-0.5 mt-1 rounded-full bg-frost-900/60 overflow-hidden w-full">
            <div
              className="h-full bg-gradient-to-r from-frost-300 to-white animate-[progress_2s_ease-in-out_infinite]"
              style={{ width: "60%" }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
