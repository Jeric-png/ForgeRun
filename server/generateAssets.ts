import type { Plugin, ViteDevServer } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export type GenerateRequest = {
  userPrompt?: string;
  scene?: string;
  weapon?: string;
  gameType?: string;
  mood?: string;
  target?: "background" | "boss" | "character" | "all";
  phase?: 1 | 2 | 3;
};

// ── Style anchor appended to every prompt ────────────────────────────────────
// Forces a unified visual language across all three assets.
const PIXEL_ANCHOR =
  "pixel art style, 16-bit retro game art, bold black outlines, chunky flat colors, crisp pixel edges, no photorealism, no blurry gradients, no text, no watermarks, game asset quality";

const PHASE_MODIFIERS: Record<number, string> = {
  1: "daytime calm, clear atmosphere",
  2: "intensifying blizzard, darker sky, more debris swirling",
  3: "apocalyptic frozen storm, extreme chaos, screen-filling ice shards",
};

const IMAGE_MODEL = "gpt-image-1.5";

// ── Prompt builders ───────────────────────────────────────────────────────────

function buildBackgroundPrompt(req: GenerateRequest): string {
  const phase = req.phase ?? 1;
  const phaseMod = PHASE_MODIFIERS[phase];
  const user = req.userPrompt?.trim();

  const base = user && user.length > 12
    ? user
    : [req.scene, req.mood, req.gameType]
        .filter(Boolean)
        .join(", ") ||
      "Winter Singapore Marina Bay Sands frozen skyline at night, snow-covered palms, icy reflections";

  return `2D side-scrolling game background: ${base}. ${phaseMod}. Wide landscape, no characters, no UI. ${PIXEL_ANCHOR}`;
}

function buildBossPrompt(req: GenerateRequest): string {
  const phase = req.phase ?? 1;
  const phaseMod = PHASE_MODIFIERS[phase];
  const user = req.userPrompt?.trim();

  const bossDesc = user && user.length > 12
    ? `Boss monster matching this setting: ${user}`
    : req.gameType
    ? `${req.gameType} boss monster, large and intimidating`
    : "Frost Colossus ice giant monster, massive body, crystal spikes, glowing blue eyes";

  return `${bossDesc}. Full body centered, facing forward. ${phaseMod}. Transparent or plain dark background. ${PIXEL_ANCHOR}, full-body boss sprite, centered`;
}

function promptMentionsCharacter(prompt: string): boolean {
  return /\b(character|player|hero|operator|pilot|soldier|warrior|samurai|knight|ranger|marine|avatar|protagonist)\b/i.test(prompt);
}

function buildCharacterPrompt(req: GenerateRequest): string {
  const user = req.userPrompt?.trim();
  const theme = [req.scene, req.mood, req.gameType].filter(Boolean).join(", ") ||
    "dark pixel sci-fi boss arena";

  const weaponDesc = req.weapon
    ? `wielding a ${req.weapon}`
    : "armed with an energy rifle";

  const charDesc = user && user.length > 12 && promptMentionsCharacter(user)
    ? `Player hero character described by this prompt: ${user}. ${weaponDesc}`
    : `Invent a playable hero/operator that matches this theme: ${user && user.length > 12 ? user : theme}. ${weaponDesc}. Use the scene mood and boss fantasy as styling inspiration, but create a distinct humanoid player character`;

  return `${charDesc}. Single character only, no boss, no scene panel, no UI. Full body, standing pose, facing right, small sprite, readable silhouette. Transparent or plain dark background. ${PIXEL_ANCHOR}, full-body player character sprite, centered`;
}

// ── Palette derivation ────────────────────────────────────────────────────────

const PALETTE_SYSTEM = `You are a game art director. Given a game description, return a JSON color palette for in-game visual effects.
All 7 values MUST be JavaScript integers representing RGB hex colors (e.g. 13408767 for #CC88FF, 16776960 for #FFFF00).
Do NOT use string hex like "#FF0000" — use plain integers only.

Return STRICT JSON only, no prose:
{
  "projectileFill": <boss hazard/shard main fill color>,
  "projectileGlow": <shard outline/glow — lighter variant of fill>,
  "warningMarker":  <ground warning indicator color>,
  "areaEffect":     <area effect / breath zone fill>,
  "playerBullet":   <player bullet color — should contrast with boss projectiles>,
  "bossAura":       <boss background aura/glow — menacing, theme-appropriate>,
  "shockwave":      <ground-slam shockwave color — energetic, visible>
}

Palette guidance by theme:
- Fire / lava / volcano  → reds, oranges (0xff4400, 0xff8844)
- Ice / frost / winter   → cyan, pale blue (0xcbe6ff, 0x9ccdff)
- Shadow / void / dark   → deep purples, magentas (0x9933ff, 0xcc44ff)
- Lightning / electric   → bright yellows, whites (0xffff44, 0xffffff)
- Nature / forest        → greens, earth tones (0x44ff88, 0x88cc44)
- Cosmic / space         → deep purples + gold (0x6633cc, 0xffcc00)
- Toxic / acid           → neon greens, yellows (0x88ff00, 0xccff44)
- Ocean / water          → teals, seafoam (0x00cccc, 0x44ffdd)
Make colors vibrant, visually distinct, and readable on a dark background.`;

async function derivePalette(apiKey: string, prompt: string): Promise<Record<string, number>> {
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        temperature: 0.4,
        messages: [
          { role: "system", content: PALETTE_SYSTEM },
          { role: "user",   content: `Game theme: ${prompt}` },
        ],
      }),
    });
    if (!res.ok) throw new Error(`palette ${res.status}`);
    const data = await res.json() as { choices?: { message?: { content?: string } }[] };
    const raw  = JSON.parse(data.choices?.[0]?.message?.content ?? "{}") as Record<string, unknown>;
    // Validate: every value must be a finite number
    const validated: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "number" && Number.isFinite(v)) validated[k] = v;
    }
    return validated;
  } catch (err) {
    console.warn("[generate-assets] palette derivation failed:", (err as Error).message);
    return {};
  }
}

// ── Image generation ──────────────────────────────────────────────────────────

async function generateImage(
  apiKey: string,
  prompt: string,
  size: string
): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: IMAGE_MODEL,
      prompt,
      n: 1,
      size,
      output_format: "png",
      quality: "medium",
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${IMAGE_MODEL} error ${res.status}: ${err.slice(0, 300)}`);
  }

  const data = (await res.json()) as { data?: { b64_json?: string }[] };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error(`No image data returned from ${IMAGE_MODEL}`);
  return b64;
}

function saveAsset(publicDir: string, prefix: string, b64: string): string {
  const filename = `${prefix}-${Date.now()}.png`;
  const dir = join(publicDir, "generated");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, filename), Buffer.from(b64, "base64"));
  return `/generated/${filename}`;
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as T);
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

// ── Vite plugin ───────────────────────────────────────────────────────────────

export function generateAssetsPlugin(
  env: { OPENAI_API_KEY?: string },
  publicDir: string
): Plugin {
  return {
    name: "marina-frost-generate-assets",
    configureServer(server: ViteDevServer) {
      server.middlewares.use(
        "/api/generate-assets",
        async (req: IncomingMessage, res: ServerResponse, next) => {
          if (req.method !== "POST") return next();

          const key = env.OPENAI_API_KEY;
          if (!key) {
            res.statusCode = 503;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "OPENAI_API_KEY not configured" }));
            return;
          }

          let body: GenerateRequest;
          try {
            body = await readJson<GenerateRequest>(req);
          } catch {
            res.statusCode = 400;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "Invalid JSON body" }));
            return;
          }

          const target = body.target ?? "all";

          res.setHeader("content-type", "text/event-stream");
          res.setHeader("cache-control", "no-cache");
          res.setHeader("connection", "keep-alive");

          const send = (event: string, data: unknown) => {
            res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
          };

          try {
            let bgUrl: string | null = null;
            let bossUrl: string | null = null;
            let characterUrl: string | null = null;

            // Derive color palette in parallel with the first (slowest) image call
            const themePrompt = body.userPrompt?.trim() ||
              [body.scene, body.mood, body.gameType].filter(Boolean).join(", ") ||
              "winter frost ice";
            const palettePromise = derivePalette(key, themePrompt);

            if (target === "background" || target === "all") {
              send("status", {
                step: "generating_background",
                message: "Generating pixel art background…",
              });
              const b64 = await generateImage(key, buildBackgroundPrompt(body), "1536x1024");
              bgUrl = saveAsset(publicDir, "bg", b64);
              send("progress", { step: "background_done", backgroundUrl: bgUrl });
            }

            if (target === "boss" || target === "all") {
              send("status", {
                step: "generating_boss",
                message: "Generating pixel art boss…",
              });
              const b64 = await generateImage(key, buildBossPrompt(body), "1024x1024");
              bossUrl = saveAsset(publicDir, "boss", b64);
              send("progress", { step: "boss_done", bossSplashUrl: bossUrl });
            }

            if (target === "character" || target === "all") {
              send("status", {
                step: "generating_character",
                message: "Generating pixel art player character…",
              });
              try {
                const b64 = await generateImage(key, buildCharacterPrompt(body), "1024x1024");
                characterUrl = saveAsset(publicDir, "char", b64);
                send("progress", { step: "character_done", characterUrl });
              } catch (err) {
                const message = (err as Error).message;
                console.warn("[generate-assets] character generation failed, using default:", message);
                send("warning", {
                  step: "default_character",
                  message: "Character generation failed. Using the default operator.",
                });
              }
            }

            // Palette is usually ready long before images finish; await it now
            const palette = await palettePromise;

            send("done", { backgroundUrl: bgUrl, bossSplashUrl: bossUrl, characterUrl, palette });
            res.end();
          } catch (err) {
            send("error", { message: (err as Error).message });
            res.end();
          }
        }
      );
    },
  };
}
