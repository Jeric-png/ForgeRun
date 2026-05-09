/**
 * phaseRegen — on-the-fly background regeneration
 *
 * When the boss enters Phase 2 or Phase 3 (Enrage), this service
 * calls /api/generate-assets with a phase-specific modifier added
 * to the user's original prompt, then emits BackgroundUpdated so
 * GameScene can crossfade to the new image.
 */

import { eventBus, GameEvent } from "./eventBus";
import { ARENA_LABELS, BOSS_LABELS, runConfig, TAG_LABELS, WEAPON_LABELS } from "./runConfig";
import type { GenerateRequest } from "../../server/generateAssets";

class PhaseRegenService {
  private active = false;
  private regenerating = false;
  private handledPhases = new Set<number>();

  startRun() {
    this.active = true;
    this.regenerating = false;
    this.handledPhases.clear();
    eventBus.on(GameEvent.PhaseChange, this.onPhaseChange);
  }

  endRun() {
    this.active = false;
    eventBus.off(GameEvent.PhaseChange, this.onPhaseChange);
  }

  private onPhaseChange = (phase: number) => {
    if (!this.active) return;
    // Only trigger on Phase 2 and Phase 3 transitions, once each
    if (phase < 2) return;
    if (this.handledPhases.has(phase)) return;
    if (this.regenerating) return;

    this.handledPhases.add(phase);
    void this.regen(phase as 2 | 3);
  };

  private async regen(phase: 2 | 3) {
    // Only regenerate if the current run used generated assets
    if (!runConfig.assets.usingGenerated) return;

    this.regenerating = true;
    console.log(`[phaseRegen] Phase ${phase} transition — regenerating background…`);

    const body: GenerateRequest = {
      userPrompt: runConfig.userPrompt || undefined,
      scene: ARENA_LABELS[runConfig.setup.arena],
      weapon: WEAPON_LABELS[runConfig.setup.weapon],
      gameType: BOSS_LABELS[runConfig.setup.boss],
      mood: runConfig.setup.tags[0] ? TAG_LABELS[runConfig.setup.tags[0]] : undefined,
      target: "background",
      phase,
    };

    try {
      const res = await fetch("/api/generate-assets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let event = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("event: ")) {
            event = line.slice(7).trim();
          } else if (line.startsWith("data: ")) {
            const data = JSON.parse(line.slice(6)) as { backgroundUrl?: string; message?: string };
            if (event === "done" && data.backgroundUrl) {
              console.log(`[phaseRegen] New background ready: ${data.backgroundUrl}`);
              runConfig.assets = {
                ...runConfig.assets,
                backgroundUrl: data.backgroundUrl,
              };
              eventBus.emit(GameEvent.BackgroundUpdated, data.backgroundUrl);
            }
            event = "";
          }
        }
      }
    } catch (err) {
      console.warn("[phaseRegen] Background regen failed:", (err as Error).message);
    } finally {
      this.regenerating = false;
    }
  }
}

export const phaseRegen = new PhaseRegenService();
