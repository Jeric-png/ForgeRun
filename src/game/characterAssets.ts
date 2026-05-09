import { PRESET_ASSET_PACKS } from "./presetAssets";
import { GeneratedAssets } from "./runConfig";

const STORAGE_KEY = "forgerun.characterAssets.v1";
const MAX_STORED_ASSETS = 12;

export const BUNDLED_CHARACTER_ASSETS = PRESET_ASSET_PACKS
  .map((pack) => pack.assets.characterUrl)
  .filter((url): url is string => Boolean(url));

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function uniqueUrls(urls: string[]) {
  return Array.from(new Set(urls.filter(Boolean)));
}

export function loadStoredCharacterAssets(): string[] {
  if (!canUseStorage()) return [];

  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((url): url is string => typeof url === "string" && url.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function rememberCharacterAsset(url: string | null | undefined) {
  if (!url || !canUseStorage()) return;

  const urls = uniqueUrls([url, ...loadStoredCharacterAssets()]).slice(0, MAX_STORED_ASSETS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(urls));
  } catch {
    // Non-critical. The current run can still use the in-memory asset URL.
  }
}

export function pickFallbackCharacterAsset(): string {
  const pool = uniqueUrls([...loadStoredCharacterAssets(), ...BUNDLED_CHARACTER_ASSETS]);
  return pool[Math.floor(Math.random() * pool.length)] ?? BUNDLED_CHARACTER_ASSETS[0];
}

export function ensureCharacterAsset(assets: GeneratedAssets): GeneratedAssets {
  if (assets.characterUrl) {
    rememberCharacterAsset(assets.characterUrl);
    return assets;
  }

  const fallbackCharacterUrl = pickFallbackCharacterAsset();
  return {
    ...assets,
    characterUrl: fallbackCharacterUrl,
    usingGenerated: Boolean(assets.usingGenerated || fallbackCharacterUrl),
  };
}
