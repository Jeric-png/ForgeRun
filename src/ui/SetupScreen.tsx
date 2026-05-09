import { useState } from "react";
import ForgeFrame from "./ForgeFrame";
import { generateAssetsForRun } from "../game/assetGeneration";
import { getPresetAssetPack, PRESET_ASSET_PACKS } from "../game/presetAssets";
import {
  ARENA_LABELS,
  ArenaPreset,
  BOSS_LABELS,
  BossArchetype,
  DEFAULT_PALETTE,
  GeneratedAssets,
  RunSetup,
  StyleTag,
  TAG_LABELS,
  WEAPON_LABELS,
  WeaponStyle,
} from "../game/runConfig";

type Props = {
  onGenerate: (setup: RunSetup, promptOverride: string, assets?: GeneratedAssets) => void;
  onSkip: (setup: RunSetup) => void;
};

type Stage = "prompt" | "generating" | "preview";
type AssetSource = "generate" | string;

export default function SetupScreen({ onGenerate, onSkip }: Props) {
  const [stage, setStage] = useState<Stage>("prompt");
  const [userPrompt, setUserPrompt] = useState("");
  const [arena, setArena] = useState<ArenaPreset>("winter_mbs");
  const [weapon, setWeapon] = useState<WeaponStyle>("energy_rifle");
  const [boss, setBoss] = useState<BossArchetype>("frost_colossus");
  const [mood, setMood] = useState<StyleTag>("heavy_snow");
  const [assetSource, setAssetSource] = useState<AssetSource>("generate");
  const [generated, setGenerated] = useState<GeneratedAssets | null>(null);
  const [generationStep, setGenerationStep] = useState("Awaiting prompt");
  const [generationError, setGenerationError] = useState<string | null>(null);

  const selectedPreset = getPresetAssetPack(assetSource);
  const autoPrompt = [ARENA_LABELS[arena], TAG_LABELS[mood], BOSS_LABELS[boss], `Player weapon: ${WEAPON_LABELS[weapon]}`].join(", ");
  const effectivePrompt = userPrompt.trim().length > 8 ? userPrompt.trim() : selectedPreset?.suggestedPrompt ?? autoPrompt;
  const runSetup: RunSetup = { arena, boss, weapon, tags: [mood] };

  const selectAssetSource = (value: AssetSource) => {
    setAssetSource(value);
    const preset = getPresetAssetPack(value);
    if (!preset) return;
    if (preset.setup.boss) setBoss(preset.setup.boss);
    if (preset.setup.tags?.[0]) setMood(preset.setup.tags[0]);
  };

  const startGeneration = async () => {
    if (selectedPreset) {
      setGenerationError(null);
      setGenerationStep("Included asset pack ready");
      setGenerated(selectedPreset.assets);
      setStage("preview");
      return;
    }

    setStage("generating");
    setGenerationError(null);
    setGenerationStep("Submitting prompt to asset generator");
    setGenerated(null);

    try {
      const assets = await generateAssetsForRun(runSetup, effectivePrompt, (progress) => {
        setGenerationStep(progress.step.replaceAll("_", " "));
        setGenerated((current) => ({
          backgroundUrl: progress.backgroundUrl ?? current?.backgroundUrl ?? null,
          bossSplashUrl: progress.bossSplashUrl ?? current?.bossSplashUrl ?? null,
          characterUrl: progress.characterUrl ?? current?.characterUrl ?? null,
          phase3BossUrl: current?.phase3BossUrl ?? null,
          sourceAssetId: current?.sourceAssetId ?? null,
          sourceAssetLabel: current?.sourceAssetLabel ?? null,
          usingGenerated: Boolean(progress.backgroundUrl || progress.bossSplashUrl || progress.characterUrl || current?.usingGenerated),
          palette: current?.palette ?? DEFAULT_PALETTE,
        }));
      });
      setGenerated(assets);
      setGenerationStep("Asset package ready");
      setStage("preview");
    } catch (err) {
      console.warn("[setup] asset preview generation failed:", err);
      setGenerationError("Generation failed. You can launch with default visuals or adjust the prompt and retry.");
      setGenerated({ backgroundUrl: null, bossSplashUrl: null, characterUrl: null, phase3BossUrl: null, sourceAssetId: null, sourceAssetLabel: null, usingGenerated: false, palette: DEFAULT_PALETTE });
      setStage("preview");
    }
  };

  const resetPrompt = () => {
    setGenerated(null);
    setGenerationError(null);
    setGenerationStep("Awaiting prompt");
    setStage("prompt");
  };

  const clearGeneratedAsset = (key: "backgroundUrl" | "bossSplashUrl" | "characterUrl") => {
    setGenerated((current) => {
      if (!current) return current;
      const next = { ...current, [key]: null };
      return {
        ...next,
        usingGenerated: Boolean(next.backgroundUrl || next.bossSplashUrl || next.characterUrl || next.phase3BossUrl),
      };
    });
  };

  return (
    <ForgeFrame
      active="forge"
      title="Forge Chamber"
      subtitle={stage === "prompt" ? "Prompt the combat fantasy before forging assets" : "Review the generated run package before deployment"}
      headerBadge={stage === "generating" ? "generating" : "build live"}
      sideStatus={stage === "preview" ? "ASSETS_READY" : "PROMPT_READY"}
      compact
      rightSlot={<div className="forge-chip hidden lg:inline-flex">GENERATOR: HOTSWAP</div>}
    >
      {stage === "prompt" && (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
          <section className="forge-panel overflow-hidden">
            <div className="dither-header flex h-9 items-center justify-between px-4">
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onPrimaryContainer">
                PROMPT_CONSOLE_v1.0
              </span>
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onPrimaryContainer">
                NATURAL LANGUAGE INPUT
              </span>
            </div>
            <div className="grid min-h-[34rem] gap-4 p-4 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="relative overflow-hidden border border-forge-outlineVariant bg-black/40 p-5">
                <div className="absolute inset-0 terminal-grid opacity-20" />
                <div className="relative flex h-full flex-col">
                  <label className="mb-3 block font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">
                    Describe What You Want
                  </label>
                  <textarea
                    value={userPrompt}
                    onChange={(event) => setUserPrompt(event.target.value)}
                    placeholder="Example: a neon pixel samurai defending a rain-soaked orbital city from a crystal machine god, electric blue weapon trails, heavy scanlines"
                    className="min-h-[16rem] flex-1 resize-none border border-forge-outlineVariant bg-black/45 px-4 py-4 text-base leading-8 text-forge-onSurface placeholder:text-forge-onSurfaceVariant/45 focus:border-forge-primaryContainer focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="forge-panel-high p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">Loadout</span>
                    <span className="material-symbols-outlined text-forge-primaryFixed">tune</span>
                  </div>
                  <div className="grid gap-2">
                    <PreviewMetric label="Scene" value={ARENA_LABELS[arena]} />
                    <PreviewMetric label="Weapon" value={WEAPON_LABELS[weapon]} />
                    <PreviewMetric label="Boss" value={BOSS_LABELS[boss]} />
                    <PreviewMetric label="Mood" value={TAG_LABELS[mood]} />
                  </div>
                </div>

                <div className="grid gap-3">
                  <button onClick={startGeneration} className="forge-button-primary h-16 px-4 text-base font-black">
                    {selectedPreset ? "Use Included Assets" : "Generate Preview"}
                  </button>
                  <button onClick={() => onSkip(runSetup)} className="forge-button-secondary h-14 px-4 text-sm font-black">
                    Quick Run Defaults
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <PanelSelect<AssetSource>
              title="Asset Source"
              icon="inventory_2"
              value={assetSource}
              onChange={selectAssetSource}
              options={[
                { value: "generate", label: "Generate New" },
                ...PRESET_ASSET_PACKS.map((pack) => ({ value: pack.id, label: pack.label })),
              ]}
            />
            <PanelSelect<ArenaPreset>
              title="Scene"
              icon="filter_hdr"
              value={arena}
              onChange={setArena}
              options={Object.entries(ARENA_LABELS).map(([value, label]) => ({ value: value as ArenaPreset, label }))}
            />
            <PanelSelect<WeaponStyle>
              title="Weapon"
              icon="bolt"
              value={weapon}
              onChange={setWeapon}
              options={Object.entries(WEAPON_LABELS).map(([value, label]) => ({ value: value as WeaponStyle, label }))}
            />
            <PanelSelect<BossArchetype>
              title="Boss"
              icon="deployed_code"
              value={boss}
              onChange={setBoss}
              options={Object.entries(BOSS_LABELS).map(([value, label]) => ({ value: value as BossArchetype, label }))}
            />
            <PanelSelect<StyleTag>
              title="Mood"
              icon="palette"
              value={mood}
              onChange={setMood}
              options={Object.entries(TAG_LABELS).map(([value, label]) => ({ value: value as StyleTag, label }))}
            />
          </section>
        </div>
      )}

      {stage === "generating" && (
        <div className="grid h-full min-h-[34rem] place-items-center">
          <div className="w-full max-w-3xl border border-forge-outlineVariant bg-black/45 p-8 text-center">
            <div className="mx-auto mb-6 grid h-32 w-32 place-items-center border-2 border-forge-primaryContainer/70">
              <span className="material-symbols-outlined animate-pulse text-6xl text-forge-primaryContainer">manufacturing</span>
            </div>
            <div className="font-display text-4xl font-extrabold uppercase tracking-[0.12em] text-forge-primary">
              Forging Assets
            </div>
            <p className="mt-3 text-sm uppercase tracking-[0.16em] text-forge-onSurfaceVariant">{generationStep}</p>
            <div className="mt-6 flex justify-center gap-2">
              {Array.from({ length: 18 }).map((_, index) => (
                <div key={index} className="h-5 w-4 animate-pulse bg-forge-primaryContainer" style={{ animationDelay: `${index * 70}ms` }} />
              ))}
            </div>
            <p className="mx-auto mt-6 max-w-xl text-sm leading-6 text-forge-onSurfaceVariant">{effectivePrompt}</p>
          </div>
        </div>
      )}

      {stage === "preview" && (
        <div className="grid gap-4 xl:grid-cols-[1.35fr_0.85fr]">
          <section className="forge-panel overflow-hidden">
            <div className="dither-header flex h-9 items-center justify-between px-4">
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onPrimaryContainer">
                GENERATED_RUN_PACKAGE
              </span>
              <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onPrimaryContainer">
                {generated?.usingGenerated ? "ASSETS READY" : "DEFAULT VISUALS"}
              </span>
            </div>
            <div className="grid gap-4 p-4 lg:grid-cols-[1.2fr_0.8fr]">
              <GeneratedSceneCard
                title="Your Scene"
                imageUrl={generated?.backgroundUrl ?? null}
                fallback={ARENA_LABELS[arena]}
                onImageError={() => clearGeneratedAsset("backgroundUrl")}
                large
              />
              <div className="grid gap-4">
                <GeneratedSceneCard
                  title="Your Character"
                  imageUrl={generated?.characterUrl ?? null}
                  fallback="Default Operator"
                  onImageError={() => clearGeneratedAsset("characterUrl")}
                />
                <GeneratedSceneCard
                  title="Your Boss"
                  imageUrl={generated?.bossSplashUrl ?? null}
                  fallback={BOSS_LABELS[boss]}
                  onImageError={() => clearGeneratedAsset("bossSplashUrl")}
                />
              </div>
            </div>
          </section>

          <section className="flex flex-col justify-end gap-3">
            {generationError && (
              <div className="border border-forge-error bg-forge-errorContainer/30 p-4 text-sm leading-6 text-forge-error">
                {generationError}
              </div>
            )}
            {generated?.sourceAssetLabel && (
              <div className="border border-forge-primaryContainer/70 bg-forge-primaryContainer/10 p-4 text-sm leading-6 text-forge-primaryFixed">
                Included asset pack selected: {generated.sourceAssetLabel}. Phase 3 will use its evolved boss variant first.
              </div>
            )}

            <div className="grid gap-3">
              <button
                onClick={() => onGenerate(runSetup, effectivePrompt, generated ?? undefined)}
                className="forge-button-primary h-16 px-4 text-base font-black"
              >
                Deploy This Run
              </button>
              <button onClick={resetPrompt} className="forge-button-secondary h-14 px-4 text-sm font-black">
                Edit Prompt
              </button>
            </div>
          </section>
        </div>
      )}
    </ForgeFrame>
  );
}

function PanelSelect<T extends string>({
  title,
  icon,
  value,
  onChange,
  options,
}: {
  title: string;
  icon: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="forge-panel-high p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">{title}</span>
        <span className="material-symbols-outlined text-forge-primaryFixed">{icon}</span>
      </div>
      <div className="space-y-1">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              onClick={() => onChange(option.value)}
              className={
                "flex w-full items-center justify-between border px-3 py-2.5 text-left transition-colors " +
                (active
                  ? "border-forge-primaryContainer bg-forge-primaryContainer/10 text-forge-primary"
                  : "border-forge-outlineVariant bg-black/20 text-forge-onSurfaceVariant hover:border-forge-primaryContainer/60 hover:text-forge-onSurface")
              }
            >
              <span className="font-label text-[11px] uppercase tracking-[0.16em]">{option.label}</span>
              <span className="material-symbols-outlined text-base" style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}>
                {active ? "check_circle" : "radio_button_unchecked"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GeneratedSceneCard({
  title,
  imageUrl,
  fallback,
  onImageError,
  large,
}: {
  title: string;
  imageUrl: string | null;
  fallback: string;
  onImageError?: () => void;
  large?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canShowImage = Boolean(imageUrl && failedUrl !== imageUrl);

  return (
    <div className={`relative overflow-hidden border border-forge-outlineVariant bg-black/40 ${large ? "min-h-[32rem]" : "min-h-[15.5rem]"}`}>
      {canShowImage ? (
        <img
          src={imageUrl!}
          alt={title}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => {
            setFailedUrl(imageUrl);
            onImageError?.();
          }}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center terminal-grid">
          <div className="text-center">
            <span className="material-symbols-outlined text-6xl text-forge-primaryContainer">
              {title.toLowerCase().includes("character") ? "person" : "image"}
            </span>
            <div className="mt-3 font-display text-2xl font-extrabold uppercase text-forge-primary">{fallback}</div>
          </div>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />
      <div className="absolute bottom-4 left-4 right-4">
        <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">{title}</div>
        <div className="mt-1 font-display text-2xl font-extrabold uppercase text-forge-primary">{fallback}</div>
      </div>
    </div>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-forge-outlineVariant bg-forge-low/85 px-3 py-2">
      <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{label}</div>
      <div className="mt-1 font-display text-lg font-extrabold uppercase text-forge-primary">{value}</div>
    </div>
  );
}
