export type Playstyle = "camper" | "aggressive" | "balanced" | "cautious";

export type PlayerProfile = {
  playstyle: Playstyle;
  mobility: number;         // 0–1 normalised
  accuracy: number;         // 0–1 normalised
  avgX: number;             // 0–1 (0=left wall, 1=right wall)
  dodgeRate: number;        // 0–1 normalised
  calibratedAt: number;     // Unix ms timestamp
  adaptionLabsDatasetId: string | null;  // Adaption Labs job ID for polling
  fewShotExamples: string | null;        // JSON string – improved examples after job completes
};

const STORAGE_KEY = "marina_frost_player_profile_v1";

export function loadProfile(): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PlayerProfile) : null;
  } catch {
    return null;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // storage quota or private mode – silently ignore
  }
}

export function clearProfile(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Translate a player profile into initial boss-param adjustments applied at
 * the start of Round 2.  Values stay within the normal guardrail ranges.
 */
export function deriveInitialBossParams(profile: PlayerProfile): Record<string, number> {
  const p: Record<string, number> = {};

  if (profile.playstyle === "aggressive" && profile.accuracy > 0.5) {
    // Skilled aggressive player – tighten the screws slightly
    p.monsterAggression = 1.2;
    p.attackFrequency = 1.1;
  } else if (profile.playstyle === "camper") {
    // Camper – boss hunts them down
    p.monsterAggression = 1.3;
  } else if (profile.playstyle === "cautious" || profile.accuracy < 0.3) {
    // Struggling player – give them more time to react
    p.warningDurationMs = 1500;
    p.projectileSpeed = 0.85;
    p.attackFrequency = 0.85;
  }

  // Very accurate and dodgy – speed things up
  if (profile.accuracy > 0.6 && profile.dodgeRate > 0.6) {
    p.projectileSpeed = Math.min(1.3, (p.projectileSpeed ?? 1.0) * 1.2);
    p.attackFrequency = Math.min(1.3, (p.attackFrequency ?? 1.0) * 1.1);
  }

  return p;
}
