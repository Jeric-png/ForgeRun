/**
 * /api/calibrate  – POST
 *   Receives 15-second calibration telemetry.
 *   Instantly analyses with OpenAI/Gemini and returns a player profile.
 *   Adaption Labs is NOT used here — it needs real session data, not raw position samples.
 *   See sessionExportApi.ts for the legitimate Adaption Labs integration.
 */

import type { Plugin, ViteDevServer } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";

type EnvBag = {
  OPENAI_API_KEY?: string;
  GEMINI_API_KEY?: string;
};

type CalibPayload = {
  shotsFired: number;
  shotsHit: number;
  dodgeAttempts: number;
  positionSamples: number[];
  durationMs: number;
  bossKilled: boolean;
};

export type PlayerProfile = {
  playstyle: "camper" | "aggressive" | "balanced" | "cautious";
  mobility: number;
  accuracy: number;
  avgX: number;
  dodgeRate: number;
};

// ─── helpers ────────────────────────────────────────────────────────────────

async function readJson<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) as T : {} as T); }
      catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timeout ${ms}ms`)), ms);
    p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
  });
}

// ─── instant AI profile analysis ────────────────────────────────────────────

const PROFILE_SYSTEM = `You are a player-profiling engine for a 2D boss-fight game.
Given a 15-second calibration session's raw stats, return a JSON player profile.

Respond with STRICT JSON ONLY – no prose, no markdown:
{
  "playstyle": "camper" | "aggressive" | "balanced" | "cautious",
  "mobility": <0–1>,
  "accuracy": <0–1>,
  "avgX": <0–1>,
  "dodgeRate": <0–1>,
  "reasoning": "<1 short sentence>"
}

Rules:
- mobility: how much position variance there is in positionSamples (0=never moved, 1=crossed arena constantly)
- accuracy: shotsHit / max(shotsFired, 1)
- avgX: mean of positionSamples
- dodgeRate: dodgeAttempts / max(10, durationMs/1000) capped at 1
- playstyle heuristics:
    "camper"     → mobility < 0.2
    "aggressive" → accuracy > 0.5 AND mobility > 0.4
    "cautious"   → dodgeRate > 0.4 AND accuracy < 0.4
    "balanced"   → everything else`;

async function analyseWithOpenAI(key: string, data: CalibPayload): Promise<PlayerProfile> {
  const r = await withTimeout(
    fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        temperature: 0.2,
        messages: [
          { role: "system", content: PROFILE_SYSTEM },
          { role: "user", content: JSON.stringify(data) },
        ],
      }),
    }),
    8000
  );
  if (!r.ok) throw new Error(`openai_${r.status}`);
  const d = await r.json() as { choices?: { message?: { content?: string } }[] };
  return JSON.parse(d.choices?.[0]?.message?.content ?? "{}") as PlayerProfile;
}

async function analyseWithGemini(key: string, data: CalibPayload): Promise<PlayerProfile> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(key)}`;
  const r = await withTimeout(
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { role: "system", parts: [{ text: PROFILE_SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(data) }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    }),
    8000
  );
  if (!r.ok) throw new Error(`gemini_${r.status}`);
  const d = await r.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return JSON.parse(d.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}") as PlayerProfile;
}

function deriveProfileLocally(data: CalibPayload): PlayerProfile {
  const accuracy = data.shotsHit / Math.max(data.shotsFired, 1);
  const avgX = data.positionSamples.length
    ? data.positionSamples.reduce((a, b) => a + b, 0) / data.positionSamples.length
    : 0.5;
  const variance = data.positionSamples.length > 1
    ? data.positionSamples.reduce((sum, x) => sum + Math.pow(x - avgX, 2), 0) / data.positionSamples.length
    : 0;
  const mobility  = Math.min(1, Math.sqrt(variance) * 4);
  const dodgeRate = Math.min(1, data.dodgeAttempts / Math.max(1, data.durationMs / 1000));

  let playstyle: PlayerProfile["playstyle"] = "balanced";
  if (mobility < 0.2)                         playstyle = "camper";
  else if (accuracy > 0.5 && mobility > 0.4)  playstyle = "aggressive";
  else if (dodgeRate > 0.4 && accuracy < 0.4) playstyle = "cautious";

  return { playstyle, mobility, accuracy, avgX, dodgeRate };
}

// ─── plugin ──────────────────────────────────────────────────────────────────

export function calibrateApiPlugin(env: EnvBag): Plugin {
  return {
    name: "marina-frost-calibrate-api",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/api/calibrate", async (req: IncomingMessage, res: ServerResponse, next) => {
        if (req.method !== "POST") return next();

        try {
          const data = await readJson<CalibPayload>(req);

          let profile: PlayerProfile | null = null;

          if (env.OPENAI_API_KEY) {
            try { profile = await analyseWithOpenAI(env.OPENAI_API_KEY, data); } catch { /**/ }
          }
          if (!profile && env.GEMINI_API_KEY) {
            try { profile = await analyseWithGemini(env.GEMINI_API_KEY, data); } catch { /**/ }
          }
          if (!profile) {
            profile = deriveProfileLocally(data);
          }

          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ profile }));
        } catch (e) {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: (e as Error).message }));
        }
      });
    },
  };
}
