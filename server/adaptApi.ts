import type { Plugin, ViteDevServer } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";

type LooseProposal = {
  decision?: string;
  reason?: string;
  adjustments?: Record<string, unknown>;
  hint?: string;
};

type EnvBag = {
  OPENAI_API_KEY?: string;
  GEMINI_API_KEY?: string;
  ADAPTION_LABS_PROVIDER?: string;
  ADAPTION_API_KEY?: string;
};

const PARAM_RANGES: Record<string, { min: number; max: number }> = {
  monsterAggression:     { min: 0.5,  max: 1.5  },
  attackFrequency:       { min: 0.7,  max: 1.4  },
  warningDurationMs:     { min: 800,  max: 2000 },
  projectileSpeed:       { min: 0.7,  max: 1.4  },
  bossMovementSpeed:     { min: 0.3,  max: 2.5  },
  projectileAngleSpread: { min: 0.0,  max: 0.55 },
  bossMovementChaos:     { min: 0.0,  max: 0.9  },
};

const SYSTEM_PROMPT = `You are the adaptive difficulty engine for "Marina Frost: Adaptive Siege", a 2D cinematic boss fight.

Every 15 seconds you receive a telemetry window with gameplay stats AND an optional playerProfile from Adaption Labs calibration.
Your job: adjust BOSS BEHAVIOUR parameters so the fight stays intense but fair for THIS specific player.

═══ PARAMETERS YOU CONTROL ═══
┌─────────────────────────────┬──────────────┬─────────────────────────────────────────────┐
│ Parameter                   │ Range        │ Effect in game                              │
├─────────────────────────────┼──────────────┼─────────────────────────────────────────────┤
│ monsterAggression           │ 0.5 – 1.5   │ How hard the boss pursues the player        │
│ attackFrequency             │ 0.7 – 1.4   │ Attacks per time unit                       │
│ warningDurationMs           │ 800 – 2000  │ How long ground markers show before attack  │
│ projectileSpeed             │ 0.7 – 1.4   │ Speed of ice shards and shockwaves          │
│ bossMovementSpeed           │ 0.3 – 2.5   │ Boss lateral velocity multiplier            │
│ projectileAngleSpread       │ 0.0 – 0.55  │ Shard angle spread (0=straight, 0.55=31°)  │
│ bossMovementChaos           │ 0.0 – 0.9   │ Movement randomness (0=smooth, 0.9=frantic) │
└─────────────────────────────┴──────────────┴─────────────────────────────────────────────┘

═══ PLAYER PROFILE (from Adaption Labs calibration) ═══
When a playerProfile is present, use it to personalise the fight from the first window:
- playstyle "camper"     → raise bossMovementChaos + bossMovementSpeed to flush them out
- playstyle "aggressive" → raise projectileAngleSpread to punish reckless attacks  
- playstyle "cautious"   → longer warningDurationMs, lower projectileSpeed (reward the strategy)
- playstyle "balanced"   → start neutral, adapt purely from live telemetry

═══ TELEMETRY HEURISTICS ═══
Damage / accuracy:
- damageTaken ≥ 25 in window → decrease (longer warnings, slower projectiles, less aggression)
- dodgeSuccessRate ≥ 0.75 AND damageTaken ≤ 8 → increase difficulty
- accuracy ≤ 0.2 with shotsFired ≥ 4 → lower bossMovementSpeed so boss is easier to hit
- mostFailedAttackType == "ice_shards" with ≥ 18 dmg → longer warningDurationMs + 0 spread
- mostFailedAttackType == "ground_slam" with ≥ 20 dmg → lower projectileSpeed

Movement:
- playerMobility < 0.2 (camper) AND damage low → raise bossMovementChaos + bossMovementSpeed
- playerMobility > 0.75 (very mobile) AND damage low → raise attackFrequency + projectileAngleSpread
- playerAverageX < 0.25 (left wall hugger) → hint about centre positioning
- playerAverageX > 0.75 (right wall hugger) → hint about centre positioning
- playerMobility high BUT damage also high → decrease difficulty (trying hard, struggling)

═══ RESPONSE FORMAT ═══
Respond with STRICT JSON ONLY — no prose, no markdown:
{
  "decision": "increase" | "decrease" | "maintain",
  "reason": "<1–2 sentence human-readable reason>",
  "adjustments": { <only keys you are changing> },
  "hint": "<optional short player hint, max 120 chars>"
}

Hard rules:
- Change at most 2–3 parameters per call.
- Do NOT move any parameter more than 15% from its current value per window.
- For "maintain", omit "adjustments" entirely.
- Never touch player health. Never add keys outside the schema.
- Be decisive. Mixed signals → "maintain".`;

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function validateAndSanitize(raw: LooseProposal, currentParams: Record<string, number>) {
  const decision =
    raw.decision === "increase" || raw.decision === "decrease" || raw.decision === "maintain"
      ? raw.decision
      : "maintain";
  const reason =
    typeof raw.reason === "string" && raw.reason.length > 0
      ? raw.reason.slice(0, 280)
      : "Adaptation proposed.";
  const hint =
    typeof raw.hint === "string" && raw.hint.length > 0 ? raw.hint.slice(0, 140) : undefined;

  const sanitized: Record<string, number> = {};
  if (decision !== "maintain" && raw.adjustments && typeof raw.adjustments === "object") {
    for (const key of Object.keys(PARAM_RANGES)) {
      const incoming = (raw.adjustments as Record<string, unknown>)[key];
      if (typeof incoming !== "number" || !Number.isFinite(incoming)) continue;
      const range = PARAM_RANGES[key];
      const current =
        typeof currentParams[key] === "number" ? currentParams[key] : (range.min + range.max) / 2;
      const maxStep = key === "warningDurationMs" ? 300 : current * 0.15;
      const lo = Math.max(range.min, current - maxStep);
      const hi = Math.min(range.max, current + maxStep);
      sanitized[key] = clamp(incoming, lo, hi);
    }
  }

  return {
    decision,
    reason,
    ...(hint ? { hint } : {}),
    ...(decision !== "maintain" && Object.keys(sanitized).length > 0
      ? { adjustments: sanitized }
      : {}),
  };
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? (JSON.parse(raw) as T) : ({} as T));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout ${ms}ms`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); }
    );
  });
}

type Message = { role: "system" | "user" | "assistant"; content: string };

function buildMessages(summary: unknown, playerProfile?: unknown, fewShotExamples?: unknown[]): Message[] {
  const msgs: Message[] = [{ role: "system", content: SYSTEM_PROMPT }];

  // Inject Adaption Labs few-shot examples as assistant context
  if (fewShotExamples && Array.isArray(fewShotExamples) && fewShotExamples.length > 0) {
    msgs.push({
      role: "user",
      content: `[Adaption Labs improved examples for this player]\n${JSON.stringify(fewShotExamples)}`,
    });
    msgs.push({
      role: "assistant",
      content: "Understood. I will use these calibrated examples as context for all adaptation decisions.",
    });
  }

  // Build the user message: telemetry + profile
  const userContent: Record<string, unknown> = { summary };
  if (playerProfile) userContent.playerProfile = playerProfile;
  msgs.push({ role: "user", content: JSON.stringify(userContent) });

  return msgs;
}

async function callGPT55(key: string, messages: Message[]): Promise<LooseProposal> {
  const r = await withTimeout(
    fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-5.5",
        response_format: { type: "json_object" },
        temperature: 0.25,
        messages,
      }),
    }),
    9000
  );
  if (!r.ok) throw new Error(`gpt55_${r.status}`);
  const data = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content ?? "{}";
  return JSON.parse(text) as LooseProposal;
}

async function callOpenAI(key: string, messages: Message[]): Promise<LooseProposal> {
  const r = await withTimeout(
    fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        temperature: 0.3,
        messages,
      }),
    }),
    8000
  );
  if (!r.ok) throw new Error(`openai_${r.status}`);
  const data = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content ?? "{}";
  return JSON.parse(text) as LooseProposal;
}

async function callGemini(key: string, summary: unknown): Promise<LooseProposal> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(key)}`;
  const body = {
    systemInstruction: { role: "system", parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: JSON.stringify({ summary }) }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
  };
  const r = await withTimeout(
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    8000
  );
  if (!r.ok) throw new Error(`gemini_${r.status}`);
  const data = (await r.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  return JSON.parse(text) as LooseProposal;
}

export function adaptApiPlugin(env: EnvBag): Plugin {
  return {
    name: "marina-frost-adapt-api",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/api/adapt", async (req: IncomingMessage, res: ServerResponse, next) => {
        if (req.method !== "POST") return next();

        try {
          const body = await readJson<{
            summary?: { currentDifficultyParams?: Record<string, number> };
            playerProfile?: unknown;
            fewShotExamples?: unknown[];
          }>(req);

          const summary = body?.summary;
          if (!summary || !summary.currentDifficultyParams) {
            res.statusCode = 400;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "invalid_summary" }));
            return;
          }

          const messages = buildMessages(summary, body.playerProfile, body.fewShotExamples);
          const provider = (env.ADAPTION_LABS_PROVIDER || "openai").toLowerCase();
          const haveOpenAI = !!env.OPENAI_API_KEY;
          const haveGemini = !!env.GEMINI_API_KEY;

          let raw: LooseProposal | null = null;
          let usedProvider = "";

          // Try gpt-5.5 first (most capable), fall back to gpt-4o-mini, then Gemini
          if (haveOpenAI) {
            try {
              raw = await callGPT55(env.OPENAI_API_KEY!, messages);
              usedProvider = "gpt-5.5";
            } catch (err) {
              console.warn("[adapt-api] gpt-5.5 failed, trying gpt-4o-mini:", (err as Error).message);
              try {
                raw = await callOpenAI(env.OPENAI_API_KEY!, messages);
                usedProvider = "gpt-4o-mini";
              } catch (err2) {
                console.warn("[adapt-api] gpt-4o-mini failed:", (err2 as Error).message);
              }
            }
          }

          if (!raw && haveGemini && provider === "gemini") {
            try {
              raw = await callGemini(env.GEMINI_API_KEY!, summary);
              usedProvider = "gemini";
            } catch (err) {
              console.warn("[adapt-api] gemini failed:", (err as Error).message);
            }
          }

          if (!raw && haveGemini && !raw) {
            try {
              raw = await callGemini(env.GEMINI_API_KEY!, summary);
              usedProvider = "gemini-fallback";
            } catch { /**/ }
          }

          if (!raw) {
            res.statusCode = 503;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "no_provider_available" }));
            return;
          }

          const proposal = validateAndSanitize(raw, summary.currentDifficultyParams);
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ proposal, provider: usedProvider }));
        } catch (e) {
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "server_error", detail: (e as Error).message }));
        }
      });
    },
  };
}
