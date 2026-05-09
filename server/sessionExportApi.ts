/**
 * /api/session-export  – POST
 *
 * Called once at the end of each game session (victory or gameover).
 * Takes the session's real telemetry summaries + GPT-5.5 adaptation decisions
 * and uploads them to Adaption Labs as high-quality JSONL training pairs.
 *
 * WHY this is a valid Adaption Labs use case:
 *   - Each JSONL row is a real 15-second gameplay window (prompt) paired with
 *     the actual GPT-5.5 adaptation decision that was applied (completion).
 *   - Adaption Labs improves these pairs: adds reasoning traces, removes
 *     duplicate/trivial windows, and sharpens prompt clarity.
 *   - The improved examples are injected back as few-shots into GPT-5.5 on
 *     future sessions, making every adaptation decision sharper over time.
 *
 * /api/session-export/status?datasetId=xxx  – GET
 *   Polls Adaption Labs for job completion.
 *
 * /api/session-export/download?datasetId=xxx  – GET
 *   Downloads adapted rows and returns them as few-shot examples.
 */

import type { Plugin, ViteDevServer } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";

const ADAPTION_BASE = "https://api.adaptionlabs.ai";

type EnvBag = {
  ADAPTION_API_KEY?: string;
};

type TelemetryWindow = {
  windowIndex: number;
  currentPhase: number;
  playerHealthPercent: number;
  monsterHealthPercent: number;
  accuracy: number;
  dodgeSuccessRate: number;
  damageTaken: number;
  shotsFired: number;
  mostFailedAttackType: string | null;
  playerMobility: number;
  playerAverageX: number;
  currentDifficultyParams: Record<string, number>;
};

type AdaptationDecision = {
  windowIndex: number;
  decision: string;
  reason: string;
  before: Record<string, number>;
  after: Record<string, number>;
  hint?: string;
  source: string;
};

type SessionExportPayload = {
  sessionId: string;
  telemetryWindows: TelemetryWindow[];
  adaptationDecisions: AdaptationDecision[];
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

// ─── JSONL builder ──────────────────────────────────────────────────────────

/**
 * Converts session data into JSONL training pairs for Adaption Labs.
 *
 * prompt  = structured telemetry window description
 * completion = the adaptation decision that was made + full reasoning
 *
 * These are genuine prompt/completion pairs that Adaption Labs can:
 *   - Improve reasoning trace quality in completions
 *   - Remove duplicate/trivial windows
 *   - Rephrase prompts to highlight the most informative features
 */
function buildJsonl(payload: SessionExportPayload): string {
  const decisionByWindow = new Map<number, AdaptationDecision>();
  for (const d of payload.adaptationDecisions) {
    decisionByWindow.set(d.windowIndex, d);
  }

  const lines: string[] = [];

  for (const w of payload.telemetryWindows) {
    const dec = decisionByWindow.get(w.windowIndex);
    if (!dec) continue;

    // Build a rich, structured prompt describing what the game looked like
    const prompt = [
      `Marina Frost session ${payload.sessionId} | window ${w.windowIndex}`,
      `Phase ${w.currentPhase} | Player HP ${w.playerHealthPercent}% | Boss HP ${w.monsterHealthPercent}%`,
      `Accuracy ${(w.accuracy * 100).toFixed(0)}% | DodgeRate ${(w.dodgeSuccessRate * 100).toFixed(0)}% | DamageTaken ${w.damageTaken}`,
      `Shots ${w.shotsFired} | MostFailedAttack ${w.mostFailedAttackType ?? "none"}`,
      `Mobility ${w.playerMobility.toFixed(2)} | AvgPositionX ${w.playerAverageX.toFixed(2)}`,
      `CurrentParams: aggression=${w.currentDifficultyParams.monsterAggression?.toFixed(2)} ` +
        `freq=${w.currentDifficultyParams.attackFrequency?.toFixed(2)} ` +
        `warnMs=${w.currentDifficultyParams.warningDurationMs?.toFixed(0)} ` +
        `speed=${w.currentDifficultyParams.projectileSpeed?.toFixed(2)} ` +
        `moveSpeed=${w.currentDifficultyParams.bossMovementSpeed?.toFixed(2)} ` +
        `spread=${w.currentDifficultyParams.projectileAngleSpread?.toFixed(2)} ` +
        `chaos=${w.currentDifficultyParams.bossMovementChaos?.toFixed(2)}`,
    ].join(" | ");

    // Build the completion: the actual decision + what changed + why
    const changedParams = Object.entries(dec.after)
      .filter(([k, v]) => Math.abs(v - (dec.before[k] ?? v)) > 0.001)
      .map(([k, v]) => `${k}: ${dec.before[k]?.toFixed(2)} → ${v.toFixed(2)}`)
      .join(", ");

    const completion = [
      `Decision: ${dec.decision.toUpperCase()}`,
      `Reason: ${dec.reason}`,
      changedParams ? `Adjustments: ${changedParams}` : "No parameter changes.",
      dec.hint ? `Hint: ${dec.hint}` : "",
      `Source: ${dec.source}`,
    ].filter(Boolean).join(" | ");

    lines.push(JSON.stringify({ prompt, completion }));
  }

  return lines.join("\n");
}

// ─── Adaption Labs upload ────────────────────────────────────────────────────

async function uploadToAdaptionLabs(apiKey: string, jsonl: string, sessionId: string): Promise<string | null> {
  try {
    const blob = Buffer.from(jsonl, "utf-8");

    // 1. Initiate upload → presigned S3 URL
    const initRes = await fetch(`${ADAPTION_BASE}/api/v1/datasets/upload/initiate`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        file_format: "jsonl",
        name: `marina-frost-session-${sessionId}-${Date.now()}`,
      }),
    });
    if (!initRes.ok) {
      console.warn("[session-export] Adaption Labs initiate failed:", initRes.status, await initRes.text());
      return null;
    }
    const { upload_url, s3_key } = await initRes.json() as { upload_url: string; s3_key: string };

    // 2. PUT JSONL content to S3
    const s3Res = await fetch(upload_url, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: blob,
    });
    if (!s3Res.ok) {
      console.warn("[session-export] S3 PUT failed:", s3Res.status);
      return null;
    }

    // 3. Complete upload → triggers Adaption Labs preprocessing pipeline
    const completeRes = await fetch(`${ADAPTION_BASE}/api/v1/datasets/upload/complete`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        file_format: "jsonl",
        file_size_bytes: blob.byteLength,
        name: `marina-frost-session-${sessionId}`,
        s3_key,
      }),
    });
    if (!completeRes.ok) {
      console.warn("[session-export] Adaption Labs complete failed:", completeRes.status);
      return null;
    }
    const { dataset_id } = await completeRes.json() as { dataset_id: string };
    console.log(`[session-export] Dataset created: ${dataset_id}`);

    // 4. Start adaptation run – Adaption Labs improves the prompt/completion pairs
    const runRes = await fetch(`${ADAPTION_BASE}/api/v1/datasets/${dataset_id}/run`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        column_mapping: { prompt: "prompt", completion: "completion" },
      }),
    });
    if (!runRes.ok) {
      console.warn("[session-export] Adaption Labs run failed:", runRes.status);
      return dataset_id;
    }
    const run = await runRes.json() as { run_id?: string; estimated_minutes?: number };
    console.log(`[session-export] Adaptation run started: ${run.run_id}, ~${run.estimated_minutes ?? "?"}min`);

    return dataset_id;
  } catch (err) {
    console.warn("[session-export] upload error:", (err as Error).message);
    return null;
  }
}

// ─── plugin ──────────────────────────────────────────────────────────────────

export function sessionExportApiPlugin(env: EnvBag): Plugin {
  return {
    name: "marina-frost-session-export-api",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/api/session-export", async (req: IncomingMessage, res: ServerResponse, next) => {

        // ── GET /api/session-export/status?datasetId=xxx ──
        if (req.method === "GET" && (req.url ?? "").startsWith("/status")) {
          const datasetId = new URLSearchParams((req.url ?? "").split("?")[1] ?? "").get("datasetId");
          if (!datasetId || !env.ADAPTION_API_KEY) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: "missing_params" }));
            return;
          }
          try {
            const r = await fetch(`${ADAPTION_BASE}/api/v1/datasets/${datasetId}/status`, {
              headers: { authorization: `Bearer ${env.ADAPTION_API_KEY}` },
            });
            const d = await r.json();
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(d));
          } catch (e) {
            res.writeHead(500, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: (e as Error).message }));
          }
          return;
        }

        // ── GET /api/session-export/download?datasetId=xxx ──
        if (req.method === "GET" && (req.url ?? "").startsWith("/download")) {
          const datasetId = new URLSearchParams((req.url ?? "").split("?")[1] ?? "").get("datasetId");
          if (!datasetId || !env.ADAPTION_API_KEY) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: "missing_params" }));
            return;
          }
          try {
            const r = await fetch(
              `${ADAPTION_BASE}/api/v1/datasets/${datasetId}/download?file_format=jsonl`,
              { headers: { authorization: `Bearer ${env.ADAPTION_API_KEY}` } }
            );
            if (!r.ok) throw new Error(`download ${r.status}`);
            const { download_url } = await r.json() as { download_url?: string };
            if (!download_url) throw new Error("no download_url");

            const fileRes = await fetch(download_url);
            const text    = await fileRes.text();

            // Return first 8 improved rows as few-shot examples
            const examples = text.split("\n")
              .filter(Boolean)
              .slice(0, 8)
              .map(line => { try { return JSON.parse(line); } catch { return null; } })
              .filter(Boolean);

            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ fewShotExamples: JSON.stringify(examples) }));
          } catch (e) {
            res.writeHead(500, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: (e as Error).message }));
          }
          return;
        }

        // ── POST /api/session-export ──
        if (req.method !== "POST") return next();

        try {
          const payload = await readJson<SessionExportPayload>(req);

          if (!payload.telemetryWindows?.length || !payload.adaptationDecisions?.length) {
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ skipped: true, reason: "insufficient_data" }));
            return;
          }

          const jsonl = buildJsonl(payload);
          const rowCount = jsonl.split("\n").filter(Boolean).length;

          console.log(`[session-export] Exporting ${rowCount} adaptation examples to Adaption Labs...`);

          const datasetId = env.ADAPTION_API_KEY
            ? await uploadToAdaptionLabs(env.ADAPTION_API_KEY, jsonl, payload.sessionId)
            : null;

          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({
            success: true,
            rowCount,
            datasetId,
            message: datasetId
              ? `${rowCount} adaptation examples uploaded. Adaption Labs is improving them in the background.`
              : `${rowCount} rows built but Adaption Labs key not configured.`,
          }));
        } catch (e) {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: (e as Error).message }));
        }
      });
    },
  };
}
