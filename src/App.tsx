import { useEffect, useRef, useState } from "react";
import StartScreen from "./ui/StartScreen";
import SetupScreen from "./ui/SetupScreen";
import CalibrationScreen from "./ui/CalibrationScreen";
import GameOverScreen from "./ui/GameOverScreen";
import VictoryScreen from "./ui/VictoryScreen";
import EvolutionScreen from "./ui/EvolutionScreen";
import Stage3PreviewScreen from "./ui/Stage3PreviewScreen";
import HUD from "./ui/HUD";
import TelemetryPanel from "./ui/TelemetryPanel";
import DirectorConsole from "./ui/DirectorConsole";
import PhaserGame from "./game/PhaserGame";
import { eventBus, GameEvent } from "./game/eventBus";
import { telemetry } from "./game/telemetry";
import { adaptation } from "./game/adaptation";
import { bossParams } from "./game/bossParams";
import { phaseRegen } from "./game/phaseRegen";
import { runConfig, RunSetup, GeneratedAssets } from "./game/runConfig";
import { PlayerProfile, deriveInitialBossParams } from "./game/playerProfile";
import { DEFAULT_PALETTE } from "./game/runConfig";
import { generateAssetsForRun, generateEvolvedBossForRun } from "./game/assetGeneration";
import { ensureCharacterAsset, rememberCharacterAsset } from "./game/characterAssets";

type Screen = "start" | "calibration" | "setup" | "playing" | "evolution" | "stage3-preview" | "victory" | "gameover";
type RunStage = 2 | 3;
type RunSnapshot = {
  setup: RunSetup;
  assets: GeneratedAssets;
  prompt: string;
  profile: PlayerProfile | null;
  stage: RunStage;
};

telemetry.setDifficultyProvider(() => bossParams.snapshot());

export default function App() {
  const [screen, setScreen] = useState<Screen>("start");
  const [runId, setRunId] = useState<number>(0);
  const [survivalSeconds, setSurvivalSeconds] = useState<number>(0);
  const [pendingProfile, setPendingProfile] = useState<PlayerProfile | null>(null);
  const [lastResult, setLastResult] = useState<"victory" | "gameover">("gameover");
  const [evolutionGenerating, setEvolutionGenerating] = useState(false);
  const [evolutionStatus, setEvolutionStatus] = useState("Stage 2 telemetry is ready for boss evolution.");
  const [pendingStage3Run, setPendingStage3Run] = useState<RunSnapshot | null>(null);
  const activeRunTokenRef = useRef(0);
  const currentRunRef = useRef<RunSnapshot | null>(null);

  // On app load: if a previous Adaption Labs job completed, pull improved few-shots
  useEffect(() => {
    const checkAdaptionLabs = async () => {
      const { loadProfile, saveProfile } = await import("./game/playerProfile");
      const profile = loadProfile();
      if (!profile?.adaptionLabsDatasetId || profile.fewShotExamples) return;
      try {
        const sr = await fetch(`/api/session-export/status?datasetId=${profile.adaptionLabsDatasetId}`);
        const status = await sr.json() as { status?: string };
        if (status.status === "succeeded" || status.status === "ready") {
          const dr = await fetch(`/api/session-export/download?datasetId=${profile.adaptionLabsDatasetId}`);
          const dd = await dr.json() as { fewShotExamples?: string };
          if (dd.fewShotExamples) {
            saveProfile({ ...profile, fewShotExamples: dd.fewShotExamples });
            console.log("[app] Adaption Labs few-shot examples loaded into profile.");
          }
        }
      } catch { /**/ }
    };
    void checkAdaptionLabs();
  }, []);

  const exportSession = async () => {
    const windows   = telemetry.getSummaries();
    const decisions = adaptation.getAdaptations();
    if (!windows.length || !decisions.length) return;
    try {
      const res = await fetch("/api/session-export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: `session_${Date.now()}`,
          telemetryWindows: windows,
          adaptationDecisions: decisions,
        }),
      });
      const data = await res.json() as { datasetId?: string; rowCount?: number };
      if (data.datasetId) {
        // Update localStorage profile with new dataset ID for background polling
        const { loadProfile, saveProfile } = await import("./game/playerProfile");
        const profile = loadProfile();
        if (profile) {
          saveProfile({ ...profile, adaptionLabsDatasetId: data.datasetId });
          console.log(`[session-export] ${data.rowCount} rows sent to Adaption Labs (dataset: ${data.datasetId})`);
        }
      }
    } catch (err) {
      console.warn("[session-export] failed:", err);
    }
  };

  useEffect(() => {
    const onVictory = (s: number) => {
      setSurvivalSeconds(s);
      setLastResult("victory");
      phaseRegen.endRun();
      adaptation.endRun();
      telemetry.endRun();
      void exportSession();
      setScreen(currentRunRef.current?.stage === 2 ? "evolution" : "victory");
    };
    const onGameOver = (s: number) => {
      setSurvivalSeconds(s);
      setLastResult("gameover");
      phaseRegen.endRun();
      adaptation.endRun();
      telemetry.endRun();
      void exportSession();
      setScreen(currentRunRef.current?.stage === 2 ? "evolution" : "gameover");
    };
    eventBus.on(GameEvent.Victory, onVictory);
    eventBus.on(GameEvent.GameOver, onGameOver);
    return () => {
      eventBus.off(GameEvent.Victory, onVictory);
      eventBus.off(GameEvent.GameOver, onGameOver);
    };
  }, []);

  const launchRun = (setup: RunSetup, assets: GeneratedAssets, userPrompt = "", profile?: PlayerProfile, stage: RunStage = 2) => {
    activeRunTokenRef.current += 1;
    const normalizedAssets = ensureCharacterAsset(assets);
    runConfig.apply(setup, normalizedAssets, userPrompt);
    currentRunRef.current = { setup, assets: normalizedAssets, prompt: userPrompt, profile: profile ?? null, stage };
    bossParams.reset();
    // Pre-tune boss based on calibrated player profile
    if (profile) {
      const initialAdjustments = deriveInitialBossParams(profile);
      if (Object.keys(initialAdjustments).length > 0) {
        bossParams.apply(initialAdjustments);
      }
    }
    if (stage === 3) {
      bossParams.apply({
        monsterAggression: 1.15,
        attackFrequency: 1.15,
        projectileSpeed: 1.15,
        bossMovementSpeed: 1.15,
        projectileAngleSpread: 0.16,
        bossMovementChaos: 0.18,
        warningDurationMs: 960,
      });
    }
    telemetry.startRun();
    adaptation.startRun();
    phaseRegen.startRun();
    setRunId((n) => n + 1);
    setScreen("playing");
    return activeRunTokenRef.current;
  };

  const handleStart = () => setScreen("calibration");

  const handleCalibrationReady = (profile: PlayerProfile) => {
    setPendingProfile(profile);
    setScreen("setup");
  };

  const handleCalibrationSkip = () => {
    setPendingProfile(null);
    setScreen("setup");
  };

  const handleGenerate = (setup: RunSetup, prompt: string, preparedAssets?: GeneratedAssets) => {
    const profile = pendingProfile ?? undefined;
    if (preparedAssets) {
      launchRun(setup, preparedAssets, prompt, profile);
      return;
    }

    const nextToken = launchRun(
      setup,
      { backgroundUrl: null, bossSplashUrl: null, characterUrl: null, usingGenerated: false, palette: DEFAULT_PALETTE },
      prompt,
      profile
    );

    void generateAssetsForRun(setup, prompt, (progress) => {
      if (nextToken !== activeRunTokenRef.current) return;

      if (progress.backgroundUrl || progress.bossSplashUrl || progress.characterUrl) {
        runConfig.assets = {
          ...runConfig.assets,
          backgroundUrl: progress.backgroundUrl ?? runConfig.assets.backgroundUrl,
          bossSplashUrl: progress.bossSplashUrl ?? runConfig.assets.bossSplashUrl,
          characterUrl: progress.characterUrl ?? runConfig.assets.characterUrl,
          usingGenerated: true,
        };
        rememberCharacterAsset(runConfig.assets.characterUrl);
        if (currentRunRef.current) {
          currentRunRef.current.assets = runConfig.assets;
        }
        eventBus.emit(GameEvent.GeneratedAssetsUpdated, {
          backgroundUrl: progress.backgroundUrl,
          bossSplashUrl: progress.bossSplashUrl,
          characterUrl: progress.characterUrl,
          usingGenerated: true,
        });
      }
    })
      .then((assets) => {
        if (nextToken !== activeRunTokenRef.current) return;
        const normalizedAssets = ensureCharacterAsset(assets);
        runConfig.assets = normalizedAssets;
        runConfig.palette = normalizedAssets.palette;
        if (currentRunRef.current) {
          currentRunRef.current.assets = normalizedAssets;
        }
        eventBus.emit(GameEvent.GeneratedAssetsUpdated, {
          backgroundUrl: normalizedAssets.backgroundUrl,
          bossSplashUrl: normalizedAssets.bossSplashUrl,
          characterUrl: normalizedAssets.characterUrl,
          usingGenerated: normalizedAssets.usingGenerated,
        });
      })
      .catch((err) => {
        console.warn("[assets] live generation failed:", err);
      });
  };

  const handleSkip = (setup: RunSetup) => {
    launchRun(setup, { backgroundUrl: null, bossSplashUrl: null, characterUrl: null, usingGenerated: false, palette: DEFAULT_PALETTE }, "", pendingProfile ?? undefined);
  };

  const handleRetry = () => setScreen("calibration");
  const handleMenu = () => setScreen("start");
  const handleDeployStage3 = () => {
    if (!pendingStage3Run) return;
    launchRun(
      pendingStage3Run.setup,
      pendingStage3Run.assets,
      pendingStage3Run.prompt,
      pendingStage3Run.profile ?? undefined,
      3
    );
  };

  const handleEvolveToStage3 = async (forceGenerate = false) => {
    const current = currentRunRef.current;
    if (!current) return;

    setScreen("evolution");
    setEvolutionGenerating(true);
    setEvolutionStatus("Building Stage 3 evolution prompt from telemetry...");
    const summaries = telemetry.getSummaries();
    const latest = summaries[summaries.length - 1];
    const director = adaptation.getDirectorEvents();
    const lastDirector = director[director.length - 1];
    const evolvedPrompt = [
      current.prompt,
      current.assets.sourceAssetLabel
        ? `Base the Stage 3 evolution on the included asset pack: ${current.assets.sourceAssetLabel}. Keep the same core identity and silhouette, but intensify it.`
        : "",
      "Stage 3 evolved boss form. Make the boss fiercer, stronger, more detailed, more corrupted, more aggressive, and more visually dangerous.",
      latest
        ? `Telemetry read: accuracy ${Math.round(latest.accuracy * 100)}%, damage taken ${latest.damageTaken}, weapon efficiency ${Math.round(latest.weaponEfficiency * 100)}%, preferred range ${latest.preferredRange}, most failed attack ${latest.mostFailedAttackType ?? "none"}.`
        : "",
      lastDirector ? `Adaption Labs director read: ${lastDirector.playerRead}. Last director action: ${lastDirector.action}.` : "",
      "Keep it as a full-body centered pixel-art boss sprite on a dark or transparent background.",
    ].filter(Boolean).join(" ");

    if (!forceGenerate && current.assets.phase3BossUrl) {
      const evolvedAssets: GeneratedAssets = {
        ...current.assets,
        bossSplashUrl: current.assets.phase3BossUrl,
        usingGenerated: true,
      };
      const normalizedAssets = ensureCharacterAsset(evolvedAssets);
      setPendingStage3Run({
        setup: current.setup,
        assets: normalizedAssets,
        prompt: evolvedPrompt,
        profile: current.profile,
        stage: 3,
      });
      setEvolutionStatus(`Using included Phase 3 boss variant from ${current.assets.sourceAssetLabel ?? "the selected asset pack"}.`);
      setEvolutionGenerating(false);
      setScreen("stage3-preview");
      return;
    }

    try {
      const evolved = await generateEvolvedBossForRun(current.setup, evolvedPrompt, (progress) => {
        setEvolutionStatus(progress.step.replaceAll("_", " "));
      });
      const evolvedAssets: GeneratedAssets = {
        ...current.assets,
        bossSplashUrl: evolved.bossSplashUrl ?? current.assets.bossSplashUrl,
        palette: evolved.palette ?? current.assets.palette,
        usingGenerated: Boolean(current.assets.usingGenerated || evolved.bossSplashUrl),
      };
      const normalizedAssets = ensureCharacterAsset(evolvedAssets);
      setPendingStage3Run({
        setup: current.setup,
        assets: normalizedAssets,
        prompt: evolvedPrompt,
        profile: current.profile,
        stage: 3,
      });
      setEvolutionStatus("Stage 3 boss evolved. Review the preview before deployment.");
      setEvolutionGenerating(false);
      setScreen("stage3-preview");
    } catch (err) {
      console.warn("[evolution] boss evolution failed:", err);
      setPendingStage3Run({
        setup: current.setup,
        assets: ensureCharacterAsset(current.assets),
        prompt: evolvedPrompt,
        profile: current.profile,
        stage: 3,
      });
      setEvolutionStatus("Boss evolution failed. Review the existing boss visual before launching Stage 3.");
      setEvolutionGenerating(false);
      setScreen("stage3-preview");
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-forge-bg">
      {screen === "start" && <StartScreen onStart={handleStart} />}

      {screen === "calibration" && (
        <CalibrationScreen
          onReady={handleCalibrationReady}
          onSkip={handleCalibrationSkip}
        />
      )}

      {screen === "setup" && (
        <SetupScreen onGenerate={handleGenerate} onSkip={handleSkip} />
      )}

      {screen === "playing" && (
        <>
          <PhaserGame key={runId} />
          <HUD />
          <DirectorConsole />
          <TelemetryPanel />
        </>
      )}

      {screen === "evolution" && (
        <EvolutionScreen
          result={lastResult}
          survivalSeconds={survivalSeconds}
          generating={evolutionGenerating}
          status={evolutionStatus}
          onEvolve={handleEvolveToStage3}
          onMenu={handleMenu}
        />
      )}

      {screen === "stage3-preview" && pendingStage3Run && (
        <Stage3PreviewScreen
          setup={pendingStage3Run.setup}
          assets={pendingStage3Run.assets}
          status={evolutionStatus}
          generating={evolutionGenerating}
          onDeploy={handleDeployStage3}
          onRegenerate={() => void handleEvolveToStage3(true)}
          onMenu={handleMenu}
        />
      )}

      {screen === "victory" && (
        <VictoryScreen
          survivalSeconds={survivalSeconds}
          onRetry={handleRetry}
          onMenu={handleMenu}
        />
      )}

      {screen === "gameover" && (
        <GameOverScreen
          survivalSeconds={survivalSeconds}
          onRetry={handleRetry}
          onMenu={handleMenu}
        />
      )}
    </div>
  );
}
