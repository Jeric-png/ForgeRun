import {
  ARENA_LABELS,
  BOSS_LABELS,
  DEFAULT_PALETTE,
  GeneratedAssets,
  GamePalette,
  RunSetup,
  TAG_LABELS,
  WEAPON_LABELS,
} from "./runConfig";
import { ensureCharacterAsset, rememberCharacterAsset } from "./characterAssets";

type AssetProgress = {
  step: string;
  backgroundUrl?: string | null;
  bossSplashUrl?: string | null;
  characterUrl?: string | null;
};

export async function generateAssetsForRun(
  setup: RunSetup,
  promptOverride: string,
  onProgress?: (progress: AssetProgress) => void
): Promise<GeneratedAssets> {
  const body = {
    scene: ARENA_LABELS[setup.arena],
    weapon: WEAPON_LABELS[setup.weapon],
    gameType: BOSS_LABELS[setup.boss],
    mood: setup.tags[0] ? TAG_LABELS[setup.tags[0]] : undefined,
    userPrompt: promptOverride || undefined,
    target: "all",
  };

  const res = await fetch("/api/generate-assets", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    throw new Error(`server_${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let event = "";

  let backgroundUrl: string | null = null;
  let bossSplashUrl: string | null = null;
  let characterUrl: string | null = null;
  let palette: GamePalette = DEFAULT_PALETTE;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";

    for (const line of lines) {
      if (line.startsWith("event: ")) {
        event = line.slice(7).trim();
        continue;
      }

      if (!line.startsWith("data: ")) continue;
      const data = JSON.parse(line.slice(6)) as Record<string, unknown>;

      if (event === "progress") {
        if (typeof data.backgroundUrl === "string") backgroundUrl = data.backgroundUrl;
        if (typeof data.bossSplashUrl === "string") bossSplashUrl = data.bossSplashUrl;
        if (typeof data.characterUrl === "string") {
          characterUrl = data.characterUrl;
          rememberCharacterAsset(characterUrl);
        }

        onProgress?.({
          step: String(data.step ?? "progress"),
          backgroundUrl,
          bossSplashUrl,
          characterUrl,
        });
      } else if (event === "done") {
        if (typeof data.backgroundUrl === "string") backgroundUrl = data.backgroundUrl;
        if (typeof data.bossSplashUrl === "string") bossSplashUrl = data.bossSplashUrl;
        if (typeof data.characterUrl === "string") {
          characterUrl = data.characterUrl;
          rememberCharacterAsset(characterUrl);
        }

        const serverPalette = data.palette as Partial<GamePalette> | undefined;
        if (serverPalette && typeof serverPalette === "object") {
          palette = { ...DEFAULT_PALETTE, ...serverPalette } as GamePalette;
        }
      } else if (event === "warning") {
        onProgress?.({
          step: String(data.step ?? "warning"),
          backgroundUrl,
          bossSplashUrl,
          characterUrl,
        });
      } else if (event === "error") {
        throw new Error(String(data.message ?? "unknown_error"));
      }

      event = "";
    }
  }

  return ensureCharacterAsset({
    backgroundUrl,
    bossSplashUrl,
    characterUrl,
    usingGenerated: Boolean(backgroundUrl || bossSplashUrl || characterUrl),
    palette,
  });
}

export async function generateEvolvedBossForRun(
  setup: RunSetup,
  promptOverride: string,
  onProgress?: (progress: AssetProgress) => void
): Promise<Pick<GeneratedAssets, "bossSplashUrl" | "palette">> {
  const body = {
    scene: ARENA_LABELS[setup.arena],
    weapon: WEAPON_LABELS[setup.weapon],
    gameType: BOSS_LABELS[setup.boss],
    mood: setup.tags[0] ? TAG_LABELS[setup.tags[0]] : undefined,
    userPrompt: promptOverride || undefined,
    target: "boss",
    phase: 3,
  };

  const res = await fetch("/api/generate-assets", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    throw new Error(`server_${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let event = "";
  let bossSplashUrl: string | null = null;
  let palette: GamePalette = DEFAULT_PALETTE;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";

    for (const line of lines) {
      if (line.startsWith("event: ")) {
        event = line.slice(7).trim();
        continue;
      }
      if (!line.startsWith("data: ")) continue;

      const data = JSON.parse(line.slice(6)) as Record<string, unknown>;
      if (event === "progress") {
        if (typeof data.bossSplashUrl === "string") bossSplashUrl = data.bossSplashUrl;
        onProgress?.({ step: String(data.step ?? "progress"), bossSplashUrl });
      } else if (event === "done") {
        if (typeof data.bossSplashUrl === "string") bossSplashUrl = data.bossSplashUrl;
        const serverPalette = data.palette as Partial<GamePalette> | undefined;
        if (serverPalette && typeof serverPalette === "object") {
          palette = { ...DEFAULT_PALETTE, ...serverPalette } as GamePalette;
        }
      } else if (event === "error") {
        throw new Error(String(data.message ?? "unknown_error"));
      }
      event = "";
    }
  }

  return { bossSplashUrl, palette };
}
