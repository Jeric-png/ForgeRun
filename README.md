# ForgeRun

> **"Describe the world. Forge the fight."**

An adaptive AI-powered roguelike platform where players generate their own playable worlds in real time. ForgeRun turns a simple prompt into a custom combat encounter with generated arenas, adaptive bosses, evolving attack patterns, and a run that changes based on how the player fights.

**Demo video:** https://youtu.be/uDkQM__OvOo

---

## Problem Statement

Modern games give players limited freedom inside pre-built worlds.

Even procedural games often recycle the same environments, enemies, and gameplay loops, so each run starts to feel predictable after a while.

Players want:

- personalized gameplay
- unique experiences
- creative control
- adaptive challenges that evolve with them

But creating custom game worlds usually requires:

- game development knowledge
- modding tools
- level editors
- long setup times

As a result, most players consume static content instead of creating their own playable experiences.

---

## Introduction to ForgeRun

**ForgeRun** is an adaptive AI-powered roguelike platform where players can generate their own playable worlds in real time.

Players simply describe:

- the scene
- the weapon
- the atmosphere
- the gameplay style

ForgeRun dynamically creates:

- custom arenas
- adaptive bosses
- playable combat encounters
- pixel-art assets
- evolving attack patterns

Every run is unique.

The experience also adapts to how the player fights:

- aggressive players trigger harder boss phases
- defensive players influence enemy behavior
- combat patterns evolve dynamically during gameplay

ForgeRun transforms players from consumers into creators, allowing anyone to instantly forge cinematic boss-fight experiences without needing any game design knowledge.

---

## Features

### Adaptive Boss Fight
- Three-phase frost boss with escalating attack patterns: **Ice Shards**, **Frost Breath**, and **Ground Slam**.
- Boss parameters — aggression, attack frequency, warning duration, projectile speed — mutate live based on player performance.
- Phase transitions and enrage states can shift earlier or later depending on how the session is going.

### Real-Time Telemetry
- 15-second rolling windows aggregate shooting accuracy, dodge success rate, damage taken, reaction timing, and failure patterns per attack type.
- Telemetry is never streamed raw; it is summarised locally and sent as a compact payload, keeping network cost low and gameplay uninterrupted.

### Two-Mode Adaptation Engine
- **Local rules engine**: immediate, deterministic, always available — adjusts difficulty thresholds without any network call.
- **Adaption Labs integration**: LLM-backed layer that interprets telemetry context and returns reasoned recommendations validated by server-side guardrails before application.

### Generative Run Setup
- Players describe their intended run in natural language via the **Forge Chamber** setup screen.
- Weapon archetype, arena mood, boss profile, and scene palette are combined into a generation prompt.
- Assets (backgrounds, boss splash, colour palettes) are generated via the image API and cached before the fight begins — never during live gameplay.

### Player Calibration
- An optional pre-fight calibration route measures movement patterns, dodge timing, and baseline accuracy.
- Results are sent to the adaptive layer to derive an initial player profile, letting the fight start closer to the right challenge level from the very first attack.

### Stage Progression and Boss Evolution
- After Stage 2, the game synthesises the run's telemetry and adaptation history into an **evolution prompt** that regenerates a harder, adapted boss for Stage 3.
- Players can preview the evolved boss before deploying, making the progression feel earned and visible.

### Session Summary
- Every run ends with a full breakdown: accuracy, dodge rate, damage timelines, and a chronological adaptation log showing each decision, its trigger, and its outcome.
- Designed to make the adaptive layer feel transparent and fair rather than invisible or arbitrary.

### Cinematic Presentation
- Winter Marina Bay Sands arena with parallax skyline, snow particle systems, cold mist overlays, and screen-shake on slam attacks.
- Full HUD with boss phase banners, adaptation toast notifications, and a toggleable Director Console showing the live adaptive intelligence feed.

---

## GPT Images and Adaptive Solutions

### GPT Images — Generating the World Around the Fight

ForgeRun uses **GPT Image 2** generation (via `gpt-image-2` on the OpenAI Images API) to produce the visual identity of each run. Rather than shipping a single static background, the game can generate tailored scene assets based on the player's chosen configuration:

- **Arena backgrounds**: winter Marina Bay Sands skyline plates with varying weather intensity, palette, and lighting mood.
- **Boss splash art**: concept frames of the frost colossus that match the chosen boss archetype and style tags.
- **UI art treatments**: title overlays, promotional frames, and between-run visual transitions.

Generation is deliberately kept **outside the combat loop**. Images are produced during the setup phase or on the loading screen between runs, then stored and referenced as static assets. This approach eliminates generation latency from gameplay, controls cost, and ensures hitbox geometry remains fully deterministic regardless of what the generated art looks like.

The generation pipeline works as follows:

1. Player selects weapon archetype, arena layout, boss profile, and mood tags on the Forge Chamber screen.
2. The client calls `/api/generate-assets` on the server.
3. The Vite middleware constructs curated prompts, calls `gpt-4o-mini` to derive a colour palette, then calls the image API for background, boss, and character assets.
4. Progress streams back to the client; the player sees asset previews load in before deploying into the fight.
5. Generated URLs are cached and reloaded at scene transitions — never re-requested mid-combat.

For the boss evolution flow, the same pipeline regenerates boss art after Stage 2 using the evolved prompt derived from that run's telemetry, making the visual shift reflect what actually happened in play.

### Adaptive Solutions — Adaption Labs

**Adaption Labs** is the adaptive intelligence layer that sits between raw telemetry and boss parameter changes. It is the component that makes the adaptation feel intelligent rather than scripted.

**How it fits into the loop:**

```
Player plays → Phaser captures events → Telemetry aggregates every 15s
  → /api/adapt (serverless, server-side key)
    → Adaption Labs (GPT-5.5 primary, gpt-4o-mini fallback)
      → Validated, clamped proposal
        → Boss parameters update live
          → Adaptation event logged with reason
```

**What Adaption Labs receives** is a compact telemetry summary including the current boss phase, player and boss health percentages, accuracy, dodge success rate, damage taken in the last window, most-failed attack type, retry count, and the current set of active difficulty parameters.

**What it returns** is a structured recommendation: whether to increase, maintain, or decrease difficulty; which specific parameters to adjust and to what values; a human-readable reason; and an optional hint for the player.

Every recommendation passes through server-side guardrails before reaching the game:
- Values are clamped to safe gameplay ranges (e.g. monster aggression 0.5–1.5, attack frequency 0.7–1.4).
- No single adaptation window can shift any parameter by more than 15%.
- Adaptations are gated by a 15-second cooldown to prevent oscillation.
- Unknown keys and invalid values are rejected; the local rules engine takes over if the response cannot be used.

Beyond moment-to-moment tuning, Adaption Labs is also used for **player calibration** (inferring a player profile from pre-fight behaviour) and for **boss evolution** (synthesising telemetry history and directive choices into a next-stage boss configuration). In the north-star product direction, Adaption Labs will additionally consume stored run configurations and cross-session history to recommend which asset pack or arena layout to load next — connecting generative visuals and adaptive difficulty into a single personalisation layer.

---

## Stack

| Layer | Technology |
|---|---|
| UI shell | React 18 + TypeScript |
| Game engine | Phaser 3 |
| Styling | Tailwind CSS |
| Build | Vite 5 |
| Adaptive layer | Adaption Labs via OpenAI (GPT-5.5 / gpt-4o-mini) |
| Image generation | OpenAI Images API (gpt-image-2) |
| Fallback adaptation | Local deterministic rules engine |

---

## Getting Started

```bash
npm install
npm run dev   # http://localhost:5180
```

Create `.env.local` (gitignored) with server-side keys:

```
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...          # optional secondary provider
ADAPTION_LABS_PROVIDER=openai
```

If no keys are set, the game runs on the local rules engine and remains fully playable.

### Controls

| Input | Action |
|---|---|
| A / D or ← / → | Move |
| Space or click | Shoot |
| Shift | Dodge (i-frames during dash) |
| T | Toggle telemetry overlay |
| D | Toggle Director Console (Adaption Labs live feed) |
