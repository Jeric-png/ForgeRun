# Marina Frost: Adaptive Siege

Browser prototype for an adaptive cinematic boss fight. See `PRD.md` (Addendum v2 is canonical) for product scope and phase plan.

## Stack

- React + Vite + TypeScript (UI shell)
- Phaser 3 (game loop, input, collisions, particles)
- Tailwind CSS (cinematic UI)
- Vite middleware → OpenAI / Gemini for the live "Adaption Labs" service
- Local rules engine as fallback (deterministic, always available)

## Phase status

- **Phase 1 — Core playability** — done (movement, shoot, dodge, HP, win/lose, screens)
- **Phase 2 — Boss mechanics** — done (Ice Shards, Frost Breath, Ground Slam; phases 1 / 2 / Enrage)
- **Phase 3 — Telemetry** — done (15s rolling summaries; per-attack damage; dodge rate)
- **Phase 4 — Local adaptation engine** — done (rules + guardrails + clamped param ranges)
- **Phase 5 — Adaption Labs integration** — done (`POST /api/adapt`, OpenAI default, Gemini optional, falls back to local on any error/timeout)
- **Phase 6 — Polish** — done (snow particles, mist gradients, hit/phase flashes, full Session Summary)

## Run

```
npm install
npm run dev   # http://localhost:5180
npm run build
npm run preview
```

The dev server is pinned to `5180` with `strictPort` so it never silently jumps.

## Environment

Create `.env.local` (already gitignored). Server-only — never prefix with `VITE_`:

```
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
ADAPTION_LABS_PROVIDER=openai   # or "gemini"
```

If both keys are present, the configured provider runs first; the other is the secondary path. If neither key is set or the call fails, the game uses the **local rules engine** so it remains playable.

## Controls

- A / D · ← → — move
- Space / Click — shoot
- Shift — dodge (i-frames during dash)
- T — toggle the dev telemetry overlay (live 15s window stats)

## How the adaptive loop works

1. Phaser emits gameplay events (`shot-fired`, `shot-hit`, `hazard-contact`, `damage-by-type`, etc.) onto a shared event bus.
2. `src/game/telemetry.ts` aggregates them every 15s into the canonical schema (PRD A6) and emits a `TelemetrySummary`.
3. `src/game/adaptation.ts` calls `POST /api/adapt` with the summary. The Vite middleware in `server/adaptApi.ts` calls OpenAI (or Gemini) using server-side keys, validates and clamps the proposal (PRD A7 ranges + 15% delta cap).
4. On timeout/error, the client uses the deterministic local engine (`localDecide`) so the experience never stalls.
5. The applied proposal mutates `bossParams` (within ranges) — Boss/Scene read those live for cadence, warning duration, projectile speed, slam speed, breath DoT, slam damage scaling.
6. On run end, the Session Summary screen reads `telemetry.getSummaries()` and `adaptation.getAdaptations()` to show what happened and why.

## Architecture map

```
src/
  App.tsx                       Screen routing + run lifecycle
  game/
    PhaserGame.tsx              React-Phaser bridge
    eventBus.ts                 Shared bus + event/payload types
    constants.ts                Tuning constants
    bossParams.ts               Mutable, clamped difficulty params
    telemetry.ts                15s rolling summary collector
    adaptation.ts               Local rules + remote client + applier
    scenes/GameScene.ts         Loop, hazards, breath zones, shockwaves
    entities/Player.ts          Movement, shoot, dodge, slow, DoT
    entities/Boss.ts            State machine, attacks, phases
  ui/
    StartScreen.tsx
    HUD.tsx                     Bars, phase banner, adapt toast, mist
    TelemetryPanel.tsx          T-toggle dev overlay
    SessionSummary.tsx          Stats + adaptation timeline
    VictoryScreen.tsx
    GameOverScreen.tsx
server/
  adaptApi.ts                   Vite middleware: OpenAI / Gemini broker
```
