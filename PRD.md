  # Product Requirements Document (PRD)
  ## Marina Frost: Adaptive Siege

  - **Product type**: Playable prototype (adaptive cinematic boss fight); **north-star** adds user-chosen weapon / arena layout / boss archetype plus generative visuals and deeper personalization (see §5 and “GPT Image” section).
  - **Primary platform (MVP)**: Browser (desktop-first)
  - **Core innovation**: Real-time adaptation of boss behavior + support systems driven by gameplay telemetry and an adaptive intelligence layer (“Adaption Labs”); long term, the same layer also uses **user setup choices** (and history) to recommend difficulty and optionally **tailored or regenerated content**.
  - **PRD owner**: (You)
  - **Intended audience**: Hackathon team, developers, evaluators, future collaborators
  - **Last updated**: 2026-05-09

  ---

  ## 1. Executive summary

  **Marina Frost: Adaptive Siege** is a cinematic adaptive boss-fight game set in a hyperrealistic winter re-imagining of **Marina Bay Sands, Singapore**. The player fights a towering frost monster in a 2D / 2.5D arena. Unlike static difficulty modes, the game continuously measures player performance (accuracy, dodge success, reaction timing, damage taken, repeated failure points, etc.) and uses an **adaptive intelligence layer** to recommend changes to boss pacing, aggression, warnings, hazards, and subtle player support.

  **North-star product direction (beyond the first MVP)**  
  Players **choose** dimensions of the run—e.g. **weapon type**, **arena layout**, **boss archetype** (and other tags such as vibe, palette, landmark mix). Those choices drive **GPT Image–class generation** (or similar) server-side to produce **concept art → layered backgrounds, UI thumbnails, promotional frames**, and optionally **sprite bases** after human review or simple post-processing. The game still runs on a **deterministic gameplay layer** (hitboxes, timings, parity); generated art is mostly **skins and presentation**. **Adaption Labs** then consumes both **explicit user selections** (“I want ranged + tight arena + fast boss”) and **live telemetry** to output **difficulty recommendations** and, in later phases, **content suggestions** (e.g. “try a wider arena next run,” “swap to slower projectiles”) or prompts for the next generated pack.

  The MVP demonstrates a complete loop:
  - A playable boss fight with at least 3 attacks and phase progression
  - Real-time telemetry capture
  - A secure integration with **Adaption Labs** to generate adaptation recommendations
  - Storage of session + adaptation history
  - A post-game session summary showing how the experience adapted and why

  ---

  ## 2. Problem statement

  Most games rely on **static difficulty selection** (Easy/Medium/Hard), chosen before the game understands the player. This creates mismatch:
  - **Beginners**: difficulty can feel punishing and discouraging, causing churn.
  - **Experienced players**: scripted patterns become predictable, lowering replayability.
  - **Learning curve**: static modes fail to adapt as players improve across attempts.

  There is a need for a boss-fight experience that **adjusts dynamically** to player behavior, skill, mistakes, and improvement in order to keep challenge intense but fair.

  ---

  ## 3. Goals and objectives

  ### Primary goal (MVP)
  Build a playable prototype of an adaptive cinematic boss fight where the monster changes its behavior based on the player’s performance in real time.

  ### Objectives
  - **Engagement**: Increase session duration and “one more try” behavior.
  - **Fairness**: Reduce frustration for beginners while keeping the fight intense.
  - **Replayability**: Produce noticeably different encounters across runs and playstyles.
  - **Personalization**: Tailor the encounter to movement and combat habits.
  - **Demonstrability**: Provide clear session logs and a summary that prove adaptations happened for reasoned triggers.

  ### Non-goals (MVP)
  - Open-world exploration, campaign progression, multiple levels/bosses
  - Multiplayer/co-op
  - Production-grade 3D pipeline and heavy asset creation
  - Monetization, payments, storefront integration

  ---

  ## 4. Target users

  - **Casual players** seeking a fair but exciting challenge
  - **Competitive players** who want smarter boss behavior and higher skill ceiling
  - **Game developers** exploring adaptive AI patterns and telemetry-driven balancing
  - **AI product evaluators** interested in real-time personalization and explainability
  - **Players** who enjoy cinematic boss fights and replayable arcade-style challenges

  ---

  ## 5. Value proposition

  ### Core value proposition
  Transforms a normal boss fight into a **personalized encounter**. The game watches how the player moves, dodges, shoots, fails, and improves, and then adapts the monster’s behavior to keep the fight in a “right challenge zone”.

  ### Key product statement
  **Not a game with difficulty levels—an adaptive boss fight where the monster learns how you play.**

  ### North-star personalization (full product)

  - **Setup-time**: Player picks **weapon family** (beam rifle, shotgun-style spread, charge shot, etc.), **layout** (arena width, hazard density presets, skyline variant), and **boss profile** (e.g. lumbering frost colossus vs. faster shard-thrower). Optional free-text or tag chips (“more neon,” “heavier snow”) refine prompts.
  - **Generative visuals**: A **serverless** pipeline calls an image API (e.g. GPT Image 2) with **curated prompts + style locks**; outputs are **stored** (e.g. Supabase Storage) and referenced by the client. Generation runs **before the fight** or on **loading / between retries**, not every frame.
  - **Adaption Labs role (expanded)**  
    - **During play**: same as MVP—telemetry → difficulty and behavior recommendations.  
    - **Across sessions**: use **stored preferences + outcomes** to suggest the next configuration (“you died to shockwaves in narrow arenas—try standard width + longer telegraphs”) or to pick **which pre-generated asset pack** to load next.  
    - **Optional later**: generate **new** image packs when the user accepts a suggested “remix,” still async and moderated.

  The **MVP** proves combat + telemetry + Adaption Labs **without** requiring the full generative setup UI; that flow is **stretch / Phase 2+** (see §12–§13, §20).

  ---

  ## 6. Core gameplay loop

  ### Moment-to-moment loop
  1. Boss telegraphs an attack (markers, animation cues, audio cues).
  2. Player responds (move, dodge, shoot, reload/recharge).
  3. Attack resolves (hit/miss, hazards persist, shockwave timing).
  4. Telemetry records outcomes (damage, dodge success, reaction timing proxy, accuracy).
  5. Adaptive layer recommends parameter adjustments.
  6. Game applies changes gradually and logs adaptation events.

  ### Session loop (MVP)
  Start Screen → Cinematic Intro → Phase 1 → Adaptation Adjustments → Phase 2 → Final Phase → Victory/Game Over → Session Summary (metrics + adaptation history).

  ### Controls (MVP)
  - **Move**: A / D or Left / Right Arrow
  - **Shoot**: Spacebar or mouse click
  - **Dodge**: Shift
  - **Reload / recharge**: R

  ### Win/Lose conditions
  - **Win**: Monster health reaches 0
  - **Lose**: Player health reaches 0

  ---

  ## 7. Adaptive AI system

  ### Inputs (MVP vs north-star)

  | Input | MVP | North-star |
  | --- | --- | --- |
  | Live gameplay telemetry | Yes | Yes |
  | User-chosen weapon / layout / boss | Fixed or dev-only | Full setup screen + stored `run_config` |
  | Generative art parameters | N/A (hand-authored assets) | Derived from user choices + optional Adaption Labs suggestions |

  ### Telemetry to track (real time)
  Track both **event-based** and **interval-based snapshots**.

  **Combat and skill**
  - Shooting accuracy (shots fired, shots hit, rolling accuracy)
  - Missed shots rate
  - Damage dealt per 10s window (DPS proxy)
  - Dodge success rate
  - Dodge timing window (early/late vs optimal)
  - Reaction time proxy (time from telegraph start → dodge/move)

  **Survivability**
  - Damage taken (rolling windows, e.g., last 10s/30s)
  - Player health remaining
  - Time survived
  - Retry count

  **Behavior**
  - Movement patterns (distance traveled, “camping” detection, edge hugging)
  - Distance from hazards and danger zones
  - “Moving without shooting” detection

  **Difficulty friction**
  - Most failed attack type (per-attack success rates)
  - Repeated failure points (phase, time stamp, attack type)
  - Improvement across attempts (delta between runs)

  ### Adaptive adjustments (outputs)
  Recommended parameters to change:
  - Monster attack speed
  - Attack frequency / pacing
  - Monster aggression (scalar)
  - Warning / telegraph duration
  - Monster total health (light-touch, optional for MVP)
  - Player weapon recharge speed
  - Projectile speed / count
  - Hint frequency
  - Environmental hazard density
  - Phase transition timing
  - Number of simultaneous attacks
  - Damage dealt by monster
  - Cooldown between attacks

  ### Adaptation design principles (to avoid “randomness”)
  - **Gradual changes**: small deltas (e.g., max ±10–15% per 30–60s).
  - **Hysteresis**: require sustained signals; avoid oscillating up/down rapidly.
  - **Explainability**: every change must have a trigger + explanation stored and shown post-game.
  - **Do not break fantasy**: adaptations should feel like the monster “learning”, not cheating.
  - **Fail-safe**: if the adaptive service is unavailable, use balanced defaults or a local ruleset.

  ---

  ## 8. Adaption Labs integration

  ### Responsibilities
  **Game client (engine)**
  - Rendering, input, collisions, health, animations, VFX, SFX hooks, UI states

  **Adaption Labs (adaptive intelligence layer)**
  - Telemetry interpretation
  - Adaptive decision-making
  - Difficulty recommendations
  - Session-level learning
  - Adaptation history explanations (optional)
  - **North-star**: consume **user setup** (weapon, layout, boss tags) and **historical sessions** to recommend **next-run configuration**, **content packs**, or **prompt refinements** (always validated server-side; no raw API keys in client)

  **Serverless / backend**
  - Securely call Adaption Labs (protect API keys)
  - Store telemetry + adaptation events
  - Return recommendations to the client

  ### API key security requirement
  **Never expose Adaption Labs API keys in frontend code.** Browser code can be inspected; keys will be leaked. Store secrets in **server-side environment variables** and call Adaption Labs through a backend/serverless function.

  ### Example payloads
  **Example input to adaptive layer**
  ```json
  {
    "sessionId": "session_001",
    "playerHealth": 45,
    "monsterHealth": 70,
    "accuracy": 0.32,
    "dodgeSuccessRate": 0.41,
    "averageReactionTimeMs": 920,
    "damageTakenLast30Seconds": 40,
    "mostFailedAttackType": "ice_shards",
    "timeSurvivedSeconds": 95,
    "retryCount": 2,
    "currentPhase": 1
  }
  ```

  **Example output from adaptive layer**
  ```json
  {
    "difficultyAdjustment": "decrease",
    "monsterAggression": 0.65,
    "iceShardSpeed": 0.8,
    "warningDurationMs": 1500,
    "hint": "Watch the ground markers before the ice lands.",
    "nextAttackPattern": "slower_ice_shards"
  }
  ```

  ---

  ## 9. User stories

  ### Player
  - As a beginner, I want the fight to stay intense but not impossible, so I feel motivated to keep trying.
  - As a skilled player, I want the boss to unlock more complex patterns when I perform well, so the fight stays interesting.
  - As a player, I want clear telegraphs and readable feedback, so I understand why I was hit.
  - As a player, I want a post-game summary explaining adaptations, so the changes feel fair and intentional.
  - As a player, I want retries to feel meaningfully different (not identical scripted loops).

  ### Developer / evaluator
  - As a developer, I want adaptation events logged with triggers and before/after values, so I can tune thresholds and validate behavior.
  - As an evaluator, I want evidence that adaptation correlates with actual performance signals, not randomness.

  ---

  ## 10. Functional requirements

  ### Game flow screens
  - **Start screen**: title, start button, quick controls, “cinematic” presentation
  - **Cinematic intro**: short (5–10s) and skippable
  - **Boss fight**: core loop
  - **Victory screen**: result, stats, “Play again”
  - **Game-over screen**: result, stats, “Retry”
  - **Session summary**: adaptation timeline + performance breakdown

  ### Player mechanics (MVP)
  - Smooth lateral movement with acceleration/deceleration
  - Shooting with projectile collision against the monster
  - Dodge with i-frames and cooldown
  - Reload / recharge system (energy bar)

  ### Monster mechanics (MVP)
  Monster concept: massive frost reptilian monster with obsidian-like cracked scales, icy blue veins, crystal spikes, freezing mist breath.

  Attacks (minimum 3 in MVP)
  1. **Ice Shards**: falling projectiles; ground warning markers appear first.
  2. **Frost Breath**: mist zone slows movement while inside.
  3. **Ground Slam**: horizontal shockwave requiring dodge timing; screen shake.

  Boss phases (MVP)
  - Phase 1: baseline attacks, readable telegraphs
  - Phase 2: introduce combinations or faster cadence (adaptation may accelerate/delay)
  - Final / Enrage: below health threshold, unlock stronger patterns (adaptation may shift when it begins)

  ### Telemetry + adaptation loop (MVP)
  - Record metrics on interval (e.g., every 1–2 seconds) and on key events (hit, dodge, phase change, death)
  - Send summarized telemetry to serverless endpoint
  - Receive recommendation and apply to live boss parameters with guardrails (caps + hysteresis)
  - Persist to database:
    - `game_sessions`
    - `gameplay_metrics` (snapshots)
    - `adaptation_events`

  ---

  ## 11. Non-functional requirements

  ### Performance and responsiveness
  - Target **60 FPS** on typical modern laptops (MVP)
  - Input responsiveness (dodge timing should feel reliable)
  - Network calls must never block the render loop (async + queued)

  ### Reliability
  - If Adaption Labs is down or slow:
    - continue fight using last known good recommendation or balanced defaults
    - log “adaptive service unavailable” as an event

  ### Security & privacy
  - No secrets in client code
  - Store minimal user info for MVP (anonymous sessions OK)
  - Telemetry contains only gameplay signals

  ### Explainability
  - Every adaptation recommendation stored with:
    - trigger reason
    - changed params
    - previous → new values
    - short explanation shown post-game

  ---

  ## 12. MVP scope

  ### Included
  - Browser-based playable boss fight prototype
  - 2D / 2.5D arena with winter Marina Bay Sands background
  - Player movement, shooting, dodge, reload/recharge
  - Boss health + player health UI
  - 3 boss attacks (ice shards, frost breath, ground slam)
  - Telemetry tracking and storage
  - Basic adaptive system integrated via Adaption Labs
  - Post-game session summary including adaptation history

  ### Excluded (explicitly not MVP)
  - Multiplayer/co-op
  - Full story campaign / multiple levels
  - Complex character customization
  - Production-grade cinematic cutscenes pipeline
  - Multiple bosses/forms
  - **Full player-facing “pick weapon + layout + boss → live GPT Image into game” loop** (treat as Phase 2+; MVP may use one hand-tuned look like the reference frame below)

  ---

  ## 13. Stretch features

  - **User-directed run builder**: selectable **weapon archetype**, **arena layout presets**, **boss archetype**; persists choices per player/session.
  - **Generative asset pipeline**: server-side GPT Image (or equivalent) produces **skyline/arena layers**, **boss splash**, **weapon concept**; versioning and cache by `prompt_hash + config_id`.
  - **Adaption Labs + setup fusion**: recommendations that combine telemetry with chosen loadout (“beam weapon + narrow arena overloads readability—widen arena or lengthen warnings”).
  - **Remix packs**: one-tap “regenerate visuals” between runs using Adaption Labs–suggested prompt deltas.
  - Player style profiling (camper, aggressive, precision shooter, panic-dodger)
  - AI-generated post-game coaching analysis
  - Dynamic story narration
  - Adaptive soundtrack intensity
  - Replay system and shareable run seeds
  - Leaderboard based on “adaptive challenge score”
  - Procedural attack pattern generation
  - Mobile support
  - Multiplayer co-op boss fight

  ---

  ## 14. Technical architecture

  ### Recommended MVP architecture (browser-first)

  **Architecture flow**
  Player plays game  
  → Phaser tracks gameplay events  
  → React displays UI/screens  
  → Game sends telemetry to serverless API  
  → Serverless API sends telemetry to Adaption Labs  
  → Adaption Labs returns adaptation recommendation  
  → Game updates monster behavior  
  → Supabase stores session data + adaptation history

  **North-star flow (additive)**  
  Setup screen (**weapon / layout / boss** + tags)  
  → Serverless persists `run_configuration`  
  → Optional: Image API generates asset pack → **Storage CDN** → client loads before fight  
  → During fight: telemetry → Adaption Labs (can include `run_configuration` id)  
  → Recommendations tune difficulty **and optionally** suggest next `run_configuration` or next asset pack  
  → Supabase stores configs, asset references, adaptation events

  ### Components
  1. **Frontend** (React + Phaser)
    - React: screens (start, intro, game container, victory/game over, summary)
    - Phaser: game loop, input, collisions, sprites, projectiles, hazards, animations
    - Tailwind: cinematic UI styling and layout outside the canvas

  2. **Serverless API** (recommended)
    - Receives telemetry batches from client
    - Writes snapshots/events to database
    - Calls Adaption Labs securely (API key in env vars)
    - Returns recommendation to the client

  3. **Database** (Supabase Postgres)
    - Stores sessions, metric snapshots, adaptation events
    - Optionally provides Auth (anonymous or simple login)

  4. **Adaption Labs**
    - Adaptive decision system; returns recommended parameter changes

  ---

  ## 15. Data model

  Suggested tables:

  ### `players`
  - `id`
  - `username` (nullable)
  - `created_at`

  ### `game_sessions`
  - `id`
  - `player_id` (nullable for anonymous)
  - `started_at`
  - `ended_at`
  - `result` (win/lose/quit)
  - `final_score` (optional)
  - `survival_time`
  - `retries`
  - `final_monster_health`
  - `final_player_health`

  ### `gameplay_metrics` (time-series)
  - `id`
  - `session_id`
  - `timestamp`
  - `accuracy`
  - `dodge_success_rate`
  - `average_reaction_time_ms`
  - `damage_taken`
  - `shots_fired`
  - `shots_hit`
  - `player_health`
  - `monster_health`
  - `current_phase`

  ### `adaptation_events`
  - `id`
  - `session_id`
  - `timestamp`
  - `trigger_reason`
  - `adjustment_type`
  - `previous_value`
  - `new_value`
  - `explanation`

  ### `monster_state` (optional snapshots)
  - `id`
  - `session_id`
  - `phase`
  - `aggression_level`
  - `attack_frequency`
  - `projectile_speed`
  - `warning_duration`
  - `active_attack_patterns`

  ### `run_configurations` (north-star; optional in MVP)
  - `id`
  - `player_id` (nullable)
  - `weapon_archetype` (enum or string)
  - `layout_preset` (enum: narrow / standard / wide, etc.)
  - `boss_archetype` (enum or string)
  - `style_tags` (jsonb: e.g. snow density, palette)
  - `prompt_snapshot` or `prompt_hash` (for reproducibility)
  - `created_at`

  ### `generated_assets` (north-star)
  - `id`
  - `run_config_id` (nullable if shared pack)
  - `asset_type` (background_layer, boss_splash, weapon_concept, ui_frame)
  - `storage_url`
  - `model` / `provider` (e.g. gpt-image)
  - `created_at`

  ---

  ## 16. UI/UX requirements

  ### Visual direction (MVP target)
  - Winter Marina Bay Sands background + Singapore skyline at night
  - Soft snowfall, icy reflections, frosted railings, misty cold air
  - Warm building lights contrasted with monster’s glowing blue frost effects
  - Modern cinematic UI (minimal clutter, readable typography)

  ### Reference visual anchor (product intent)
  A **cinematic keyframe** matching the following reads as on-brand: **foreground** human-scale hero (e.g. modern casual look) firing a **concentrated light beam** from a **sleek futuristic rifle** with an optional **mounted digital module** (smartphone-like HUD aesthetic); **mid/background** a **massive biped frost colossus** with **rocky blue-grey hide**, **glowing blue veins/cracks**, **ice crown/spikes**, aggressive forward lean; **environment** recognizable **Marina Bay Sands towers + SkyPark**, **ArtScience Museum**, snow-laden palms, grey winter sky—**AAA-style realism**, not cartoon. Saved reference in this folder: [`assets/reference-visual-concept.png`](assets/reference-visual-concept.png). MVP may approximate this with **layers + particles** rather than matching pre-render quality.

  ### UI layout requirements
  - Boss health bar at the top
  - Player health + weapon energy bottom-left
  - Subtle attack warnings (ground markers, breath zone tint)
  - Clear damage feedback (flash/vignette, hit sound, small knockback)
  - Session summary after gameplay (metrics + adaptations)

  ### Game feel requirements
  - Smooth movement and dodge
  - Screen shake on slam
  - Satisfying weapon impact VFX/sfx
  - Snow particles and cold mist overlays
  - Phase transition effects (audio sting + visual pulse)

  ---

  ## 17. Gameplay balancing rules

  The adaptive system should maintain a “fair intensity” curve using rules that are:
  - **Explainable**
  - **Stable** (avoid up/down oscillation)
  - **Gradual** (bounded deltas)

  ### Example adaptation rules (MVP-friendly)
  - If player is repeatedly hit by **ice shards**:
    - increase warning marker duration
    - reduce shard fall speed
    - reduce shard count temporarily

  - If player consistently dodges well:
    - shorten warning duration slightly
    - increase attack frequency
    - introduce more complex shard patterns

  - If player has low accuracy:
    - slightly increase projectile size or add mild aim assist
    - reduce weapon cooldown to encourage attacking

  - If player takes too much damage in a short window:
    - reduce simultaneous attacks
    - add longer gaps between attacks

  - If player survives easily and deals high damage:
    - increase aggression scalar
    - unlock “Ice Barrage” earlier (or strengthen Phase 2)

  - If player camps:
    - introduce Frost Zone hazards near their position to encourage movement

  ### Guardrails
  - Apply changes at discrete checkpoints (e.g., every 10–20 seconds), not every frame
  - Cap adjustments per minute
  - Use smoothing/hysteresis: require sustained performance signals before changing again

  ---

  ## 18. Success metrics

  ### Engagement and retention proxy
  - Average session duration
  - % of players who retry after a loss
  - Average retry count

  ### Difficulty fit
  - Player survival time (beginner segment) improves after adaptations
  - Skilled players receive higher challenge (higher aggression / pattern complexity)
  - Win rate by segment stays within target band (e.g., not 5% and not 95%)

  ### Skill improvement
  - Accuracy improvement across attempts
  - Dodge success improvement across attempts

  ### Adaptation quality
  - Number of meaningful adaptations triggered per session
  - Adaptation stability (low oscillation frequency)
  - Player-facing summary clarity (qualitative feedback)

  ---

  ## 19. Risks and limitations

  - **Perceived rubber-banding**: players may dislike “the game helping or punishing me”.
    - Mitigation: gradual changes, clear post-game explanations, avoid extreme swings.

  - **Service latency / downtime** (Adaption Labs):
    - Mitigation: async calls, apply recommendations at intervals, fall back to local rules.

  - **Overfitting to noise**:
    - Mitigation: smoothing windows, sustained triggers, hysteresis.

  - **Scope creep (cinematic visuals + AI)**:
    - Mitigation: prioritize a tight playable loop; polish only what improves readability and wow-factor for the demo.

  - **Generative inconsistency**: image models vary layout, anatomy, logos; may breach likeness or landmarks policy.
    - Mitigation: style guides, inpainting/crop to background-only, moderation filters, manual approval for flagship packs.

  - **Latency and cost**: per-run generation spikes usage.
    - Mitigation: heavy caching, predefined packs, regeneration only between runs.

  ---

  ## 20. Future roadmap

  ### Phase 1 (MVP)
  - One arena, one boss, 3 attacks, adaptation loop, session summary

  ### Phase 2 (Polish + depth)
  - More attacks (Ice Barrage, Frost Zones), better telegraphs, audio, VFX
  - Player style profiles; better adaptation policy tuning
  - **Run builder UI** (weapon / layout / boss) + persist `run_configurations`
  - **First generative pipeline**: GPT Image backgrounds + boss splash cached per config; gameplay stats still hand-authored maps

  ### Phase 3 (Scaling)
  - More bosses/arenas, persistent profiles, leaderboards
  - Analytics dashboards and A/B testing for adaptation strategies
  - **Adaption Labs suggests next configuration** + optional “remix visuals” flows

  ### Phase 4 (Cinematic expansion)
  - 2.5D/3D enhancements, advanced cutscenes, multi-platform builds

  ---

  ## Tech stack recommendation (compare 4 options)

  ### Option 1: Browser-based MVP (Recommended for fast prototype)
  - **Frontend**: React
  - **Game**: Phaser.js
  - **UI**: Tailwind CSS
  - **Backend**: Serverless functions (e.g., Vercel / Netlify / Next.js API routes)
  - **Database/Auth**: Supabase (Postgres)
  - **Adaptive layer**: Adaption Labs API (server-side)

  **Pros**
  - Fast to build and iterate for beginners
  - Easy to demo (share a link)
  - Phaser provides scenes, sprites, collisions, input, animations, asset management (faster than raw Canvas)

  **Cons**
  - Harder to reach Unreal-level hyperrealism in real-time 3D
  - Must be careful with performance on low-end devices

  ### Option 2: Unity prototype
  - **Engine**: Unity 2D/2.5D (C#)
  - **Backend/DB**: Supabase or Firebase + Node/serverless integration
  - **Adaptive layer**: Adaption Labs API

  **Pros**
  - Strong game tooling and ecosystem
  - Good path to a production-style game build

  **Cons**
  - Steeper learning curve if new to game engines
  - WebGL builds can be heavier and less convenient for hackathon sharing

  ### Option 3: Godot prototype
  - **Engine**: Godot 2D (GDScript/C#)
  - **Backend/DB**: Supabase or Firebase + lightweight backend
  - **Adaptive layer**: Adaption Labs API

  **Pros**
  - Lightweight, approachable engine; excellent for 2D

  **Cons**
  - Smaller ecosystem than Unity
  - Integrations can feel more DIY for some teams

  ### Option 4: Unreal Engine cinematic prototype
  - **Engine**: Unreal (Blueprints)

  **Pros**
  - Best-in-class cinematic visuals, lighting, VFX potential

  **Cons**
  - Slowest for MVP iteration
  - Overkill for proving the adaptive gameplay loop quickly

  ---

  ## Final recommended stack for MVP

  ### Recommendation (MVP)
  **Browser-based stack (Option 1)**:
  - React + Phaser.js + Tailwind
  - Supabase (Postgres) for sessions/telemetry/adaptation logs
  - Serverless API layer to securely call Adaption Labs
  - Deploy on Vercel (optional)

  ### Why Phaser (vs plain Canvas)
  Phaser is better for this MVP because it already provides:
  - Scenes/state management for game flow
  - Input handling
  - Sprite/texture management and animation helpers
  - Collision helpers and structured update loop
  - Asset loading/pipeline
  This significantly reduces “engine building” time and lets you focus on gameplay + adaptation.

  ---

  ## Browser viability and using GPT Image 2 (realistic visuals)

  ### Is browser-based viable?
  **Yes—for an MVP and a strong hackathon demo.** A 2D/2.5D boss fight with cinematic overlays, particles, parallax background, post-processing-like shaders/filters (lightweight), and strong audio can look impressive in the browser.

  Where browser is strongest:
  - Fast iteration
  - Easy distribution (send a link)
  - Great for proving adaptation logic + telemetry pipeline

  Where browser is weaker:
  - Real-time hyperreal 3D at Unreal quality
  - Heavy on-the-fly asset generation inside gameplay without latency

  ### Using “GPT Image 2” (or any image generation model) for realistic scenes
  You can use image generation to create:
  - Background plates (Marina Bay Sands winter skyline)
  - Parallax layers (foreground railings, midground bay, far skyline)
  - UI art treatments (title card, overlays)
  - Boss concept frames (for marketing/screens)

  **But generating images “on the fly” during active gameplay is usually not practical** for an MVP:
  - Network latency will interrupt pacing
  - Cost can scale unpredictably
  - Quality and consistency across frames can vary

  **Recommended approach**
  - Generate assets **ahead of time** (during development) or **between runs** (loading screen), then cache them.
  - If you want adaptation-driven visuals, adapt **which pre-generated variant** is used (e.g., “heavier blizzard” background when player is doing well), instead of generating new art mid-fight.

  ### Secure integration pattern (important)
  - Client requests “background variant” or “new scene pack” from your serverless API
  - Serverless function calls image generation provider using **server-side API key**
  - Store generated image URLs in storage (e.g., Supabase Storage)
  - Client downloads the asset asynchronously and swaps it at a safe transition (phase change, retry, intro)

  ---

  ## MVP implementation plan (browser stack)

  ### Milestone A: Playable boss fight (1–3 days)
  - React shell screens + Phaser canvas integration
  - Player movement, shooting, dodge, health UI
  - Monster health + Phase 1

  ### Milestone B: Attacks + phase progression (2–4 days)
  - Implement Ice Shards, Frost Breath, Ground Slam
  - Add Phase 2 and Enrage trigger
  - Add telegraphs + readable feedback (markers, tint, screen shake)

  ### Milestone C: Telemetry + storage (2–4 days)
  - Define telemetry events + snapshot interval
  - Persist sessions + snapshots to Supabase
  - Build session summary screen from stored data

  ### Milestone D: Adaption Labs integration (2–5 days)
  - Serverless endpoint to forward telemetry to Adaption Labs securely
  - Apply recommendations with guardrails + log adaptation events
  - Fall back to local “balanced” rules if service fails

  ### Milestone E: Polish for demo (1–3 days)
  - Snow particles + cold mist overlays
  - Cinematic UI styling
  - Strong intro/victory/game-over screens
  - Make the session summary compelling and easy to read

---

# Addendum v2 — MVP clarifications and final scope (canonical)

This section supersedes any conflicting numbers/timings in the earlier PRD. If anything below differs from sections 1–20 above, **use this addendum** as the source of truth for the MVP.

## A1. MVP clarification

The first version prioritises **proving the adaptive gameplay loop over visual complexity**. The game does not need full hyperrealistic real-time rendering. It can use a high-quality static or layered background, simple animated sprites, particles, and readable UI.

The most important proof is that **player telemetry changes boss behaviour in a visible and explainable way**.

For the MVP, scope is restricted to:
- One playable browser arena
- One boss
- One weapon type
- Three boss attacks
- **Local rule-based adaptation first**
- Optional Adaption Labs API integration if available
- Session summary showing adaptation decisions

The MVP must implement a **local fallback adaptation engine** using simple rules first. Adaption Labs is then integrated as the external adaptive intelligence layer. **If Adaption Labs is unavailable, the game must still remain playable using the local ruleset.**

## A2. Core product positioning

Marina Frost is an adaptive boss-fight prototype where the game learns the player’s skill through telemetry, then adjusts monster behaviour in real time to keep the fight fair, intense, and replayable.

Positioning statements:
- A boss fight that does not ask you to choose a difficulty. It learns your difficulty through play.
- Most games ask players to adapt to the game. Marina Frost makes the game adapt to the player.
- Not a game with difficulty levels, but an adaptive boss fight where the monster learns how you play.

## A3. Adaptive decision loop (canonical: 15-second window)

Every **15 seconds**, the game calculates a short performance summary from the latest telemetry window and sends it to the adaptive layer.

Summary must include:
- damage taken in the last 15 seconds
- accuracy in the last 15 seconds
- dodge success rate in the last 15 seconds
- most failed attack type
- player health percentage
- monster health percentage
- current boss phase
- current difficulty parameters

The adaptive layer returns:
- whether to **increase**, **decrease**, or **maintain** difficulty
- which boss parameter to adjust
- the reason for the adjustment
- optional hint text

The game applies the change **gradually** and stores the adaptation event.

The game does **not** stream every minor event to the adaptive layer. It collects events locally, summarises them over the 15s window, and sends a compact telemetry summary. This is simpler, faster, and cheaper.

## A4. Adaptation engine design (two modes)

### Mode 1 — Local rules engine (must work standalone)
A deterministic ruleset adjusts difficulty using simple thresholds. Examples:
- If player takes high damage in the last 15s → reduce attack frequency slightly.
- If player is repeatedly hit by ice shards → increase warning marker duration.
- If player dodges consistently → reduce warning duration slightly.
- If player has low accuracy → reduce weapon cooldown slightly.
- If player survives too easily → increase monster aggression.
- If player camps in one area → spawn frost zones near that position.

### Mode 2 — Adaption Labs recommendation engine
Telemetry summaries are sent to Adaption Labs through a secure serverless endpoint. Adaption Labs returns recommendations such as monster aggression, warning duration, attack speed, or hint frequency.

Recommendations are validated by **server-side guardrails** before being applied.

The local rules engine acts as a **fallback and safety layer**. If Adaption Labs is unavailable, slow, or returns invalid data, the game continues using local rules.

## A5. Adaption Labs integration clarification

Adaption Labs serves as the adaptive intelligence layer. Depending on available API capabilities, it may be used to:
- analyse telemetry,
- generate difficulty recommendations,
- support session-level personalisation.

Where direct API support is limited, the MVP **simulates** the same adaptive loop using the local rules engine and a server-side abstraction layer.

Adaption Labs **does not replace the game engine**. The game engine remains responsible for rendering, controls, collisions, health, animation, attack timing, and UI. Adaption Labs only provides recommendations that influence gameplay parameters.

## A6. Telemetry summary schema (canonical)

Send a compact summary every 15s instead of streaming raw logs.

**Example input to the adaptive layer**
```json
{
  "sessionId": "session_001",
  "windowSeconds": 15,
  "currentPhase": 1,
  "playerHealthPercent": 45,
  "monsterHealthPercent": 70,
  "accuracy": 0.32,
  "dodgeSuccessRate": 0.41,
  "damageTaken": 25,
  "shotsFired": 18,
  "shotsHit": 6,
  "mostFailedAttackType": "ice_shards",
  "retryCount": 2,
  "currentDifficultyParams": {
    "monsterAggression": 0.7,
    "attackFrequency": 1.0,
    "warningDurationMs": 1200,
    "projectileSpeed": 1.0
  }
}
```

**Example output from the adaptive layer**
```json
{
  "decision": "decrease_difficulty",
  "reason": "Player took high damage from ice_shards and dodge success rate is below threshold.",
  "adjustments": {
    "warningDurationMs": 1500,
    "projectileSpeed": 0.85,
    "attackFrequency": 0.9
  },
  "hint": "Watch the ground markers before the ice lands."
}
```

## A7. AI output guardrails

Server-side guardrails must validate every recommendation before it is applied:
- Clamp returned values within safe gameplay ranges.
- Reject unknown attack names or invalid parameter keys.
- Disallow more than **15% difficulty change per adaptation window**.
- Disallow another major adaptation until at least **15 seconds** have passed.
- Disallow monster damage or attack frequency exceeding defined maximums.
- Disallow the adaptive layer from directly changing **player health**.
- If a recommendation is invalid, **fall back to local rules**.
- Log rejected recommendations for debugging.

**Safe parameter ranges (canonical)**
- `monsterAggression`: 0.5–1.5
- `attackFrequency`: 0.7–1.4
- `warningDurationMs`: 800–2000
- `projectileSpeed`: 0.7–1.4
- `hintFrequency`: 0–3 hints per minute

## A8. Build priority (sequenced)

### P1 — Core playability
Player movement, shooting, boss health, player health, win state, lose state, basic start/retry screens.

### P2 — Boss mechanics
Ice Shards, Frost Breath, Ground Slam, Phase 1, Phase 2, basic enrage state.

### P3 — Telemetry
Shots fired, shots hit, accuracy, damage taken, dodge attempts, dodge success, survival time, most failed attack type, current boss phase.

### P4 — Local adaptation
Adjust warning duration, attack speed, attack frequency, monster aggression; log adaptation reason.

### P5 — Adaption Labs integration
Serverless endpoint, secure environment variable storage, telemetry summary request, recommendation response, guardrail validation, fallback to local rules.

### P6 — Polish
Snow particles, screen shake, cinematic UI, weapon glow, monster hit effects, cold mist overlay, session summary screen.

## A9. Final MVP tech stack

**Frontend**: React, Vite, Phaser.js, Tailwind CSS  
**Backend**: Vercel Serverless Functions or Supabase Edge Functions  
**Database**: Supabase Postgres  
**Storage**: Supabase Storage (background images, boss images, generated assets, reference frames)  
**Deployment**: Vercel  
**Adaptive layer**: Local rule-based engine first; Adaption Labs API through serverless backend  
**Optional visual generation**: GPT Image–class model for **pre-generated** background plates and concept visuals (cached, never generated mid-combat)

**Why this stack**: realistic for a small team — fast browser-based development, easy deployment, secure API calls, simple session storage without a custom backend. React handles screens, Phaser handles game loop/mechanics, Tailwind handles styling, Supabase stores data, Vercel deploys.

**Phaser.js > plain Canvas** because it provides scenes/state management, sprite handling, asset loading, collision helpers, input handling, animations, structured update loop — reducing engine code from scratch.

## A10. GPT Image and generative visuals scope (MVP)

For the MVP, generative images are used **only as pre-generated visual assets**:
- background plates
- boss splash art
- title screen art
- promotional images
- optional parallax layers

The gameplay layer must not depend on live image generation.

**Why no live generation in the MVP**:
- network latency can interrupt gameplay
- cost is unpredictable
- outputs may be inconsistent
- generated images may not align with gameplay hitboxes

**Recommended approach**:
- Generate assets ahead of time during development, or between runs during a loading screen.
- Store generated assets in Supabase Storage.
- Load generated assets only at safe transition points: start screen, retry screen, phase transitions.
- Keep gameplay hitboxes, attack zones, and collision logic **deterministic** regardless of art.

## A11. Demo success criteria

The demo is successful if a user can:
1. Start the game from a browser link.
2. Move, shoot, dodge, and fight the frost monster.
3. Experience at least three different boss attacks.
4. See the boss behaviour change based on performance.
5. Finish with a session summary explaining what changed and why.
6. Understand that the key innovation is **adaptive gameplay**, not just visual effects.

## A12. Simplified MVP statement

The MVP must prove one thing clearly:

> **Player behaviour is measured, interpreted, and used to adapt the boss fight in real time.**

Everything else — hyperrealistic visuals, generative asset creation, multiple weapons, custom arenas, advanced boss archetypes — is treated as polish or future expansion.
