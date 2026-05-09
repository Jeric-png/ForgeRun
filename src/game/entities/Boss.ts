import Phaser from "phaser";
import {
  ARENA,
  BOSS,
  BOSS_TUNING,
  ICE_SHARD,
  FROST_BREATH,
  GROUND_SLAM,
  PHASES,
} from "../constants";
import { eventBus, GameEvent, AttackType } from "../eventBus";
import { bossParams } from "../bossParams";
import { runConfig } from "../runConfig";

type BossPhase = 1 | 2 | 3;
type BossState = "idle" | "active" | "recover";

type BossSceneCallbacks = Phaser.Scene & {
  registerHazard?: (rect: Phaser.GameObjects.Rectangle, damage: number, type: AttackType) => void;
  spawnBreathZone?: (side: "left" | "right") => void;
  spawnShockwave?: (originX: number, direction: -1 | 1) => void;
};

export class Boss {
  scene: BossSceneCallbacks;
  hp: number;
  maxHp: number;
  phase: BossPhase = 1;

  private state: BossState = "idle";
  private nextActionAt = 0;

  /** Main visual sprite (uses generated image or procedural texture) */
  private sprite: Phaser.GameObjects.Image;
  /** Pulsing aura behind the sprite */
  private aura: Phaser.GameObjects.Ellipse;

  /** Live world-space X — updated every frame, used for hitbox and attack origins */
  currentX: number = BOSS.centerX;
  /** Live world-space Y center — allows diagonal movement */
  currentY: number = BOSS.topY + BOSS.height / 2;

  private readonly baseY = BOSS.topY + BOSS.height / 2;

  /** Last known player X, supplied each frame by GameScene */
  private playerX: number = BOSS.centerX;
  /** Timestamp of last dash (Phase 2) */
  private lastDashAt = 0;
  /** Chaos movement – when boss next picks a new random target */
  private chaosNextChangeAt = 0;
  /** Chaos movement – current random target X */
  private chaosTarget: number = BOSS.centerX;
  /** Chaos movement – current random target Y */
  private chaostargetY: number = BOSS.topY + BOSS.height / 2;
  /** Floating offset applied on top of currentY so diagonal movement and bob don't fight */
  private floatOffset = 0;

  constructor(scene: BossSceneCallbacks, overrideMaxHp?: number) {
    this.scene = scene;
    this.maxHp = overrideMaxHp ?? BOSS.maxHp;
    this.hp = this.maxHp;

    // Aura glow — color from generated palette
    this.aura = scene.add
      .ellipse(this.currentX, this.currentY, BOSS.width * 1.25, BOSS.height * 0.6, runConfig.palette.bossAura, 0.12)
      .setDepth(4);

    // Build or reuse procedural texture, prefer generated image if available
    let texKey: string;
    const usingGenerated = scene.textures.exists("generated-boss");
    if (usingGenerated) {
      texKey = this.makeBossCutoutTexture("generated-boss");
    } else {
      texKey = this.makeBossTexture();
    }

    this.sprite = scene.add
      .image(this.currentX, this.currentY, texKey)
      .setDisplaySize(BOSS.width, BOSS.height)
      .setDepth(5);

    // Floating bob – tweens this.floatOffset so diagonal movement and bob stay independent
    scene.tweens.add({
      targets: this,
      floatOffset: { from: -8, to: 8 },
      yoyo: true,
      repeat: -1,
      duration: 1900,
      ease: "Sine.easeInOut",
    });

    // Aura pulse (scale in/out independently)
    scene.tweens.add({
      targets: this.aura,
      scaleX: { from: 1, to: 1.12 },
      scaleY: { from: 1, to: 1.08 },
      yoyo: true,
      repeat: -1,
      duration: 2400,
      ease: "Sine.easeInOut",
    });

    this.nextActionAt = scene.time.now + 1500;
  }

  takeDamage(amount: number) {
    if (this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - amount);
    eventBus.emit(GameEvent.BossHpChange, this.hp / this.maxHp);
    this.flashHit();
    if (this.hp <= 0) {
      eventBus.emit(GameEvent.BossDefeated);
    }
  }

  stagger(durationMs: number) {
    this.state = "recover";
    this.nextActionAt = Math.max(this.nextActionAt, this.scene.time.now + durationMs);
    this.scene.tweens.add({
      targets: this.sprite,
      alpha: { from: 1, to: 0.58 },
      yoyo: true,
      repeat: 5,
      duration: 90,
      onComplete: () => {
        if (this.sprite.active) this.sprite.setAlpha(1);
      },
    });
    this.scene.time.delayedCall(durationMs, () => {
      if (this.hp > 0 && this.state === "recover") this.state = "idle";
    });
  }

  forceAttackChain(intensity: number = 1) {
    if (this.hp <= 0) return;
    const attacks: AttackType[] = intensity > 1.1
      ? ["ice_shards", "frost_breath", "ground_slam"]
      : ["ice_shards", "ground_slam"];
    attacks.forEach((attack, index) => {
      this.scene.time.delayedCall(index * 520, () => {
        if (this.hp <= 0) return;
        this.state = "idle";
        this.runAttack(attack, this.scene.time.now);
      });
    });
    this.nextActionAt = this.scene.time.now + attacks.length * 650 + 900;
  }

  private flashHit() {
    const splatter = this.scene.add.graphics().setDepth(6.1);
    const originX = this.currentX + Phaser.Math.Between(-58, 58);
    const originY = this.currentY + Phaser.Math.Between(-46, 42);

    for (let i = 0; i < 16; i++) {
      const angle = Phaser.Math.FloatBetween(Math.PI * 0.08, Math.PI * 0.92);
      const dist = Phaser.Math.Between(12, 86);
      const x = originX + Math.cos(angle) * dist * Phaser.Math.RND.pick([-1, 1]);
      const y = originY - Math.sin(angle) * dist * 0.42 + Phaser.Math.Between(-12, 18);
      const size = Phaser.Math.Between(2, 5);
      const color = Phaser.Math.RND.pick([0xff2a3a, 0xb80f27, 0x6d0618, runConfig.palette.warningMarker]);
      splatter.fillStyle(color, Phaser.Math.FloatBetween(0.58, 0.92));
      splatter.fillRect(Math.round(x), Math.round(y), size, size);
    }

    this.scene.tweens.add({
      targets: splatter,
      alpha: 0,
      y: splatter.y + 10,
      duration: 220,
      ease: "Quad.easeOut",
      onComplete: () => splatter.destroy(),
    });
  }

  // ─── Procedural Frost Colossus texture ────────────────────────────────────

  private makeBossTexture(): string {
    const key = "boss-tex";
    if (this.scene.textures.exists(key)) return key;

    const W = BOSS.width;   // 320
    const H = BOSS.height;  // 360
    const cx = W / 2;       // 160

    const g = this.scene.make.graphics({ x: 0, y: 0 });

    // ── 1. Back crystal spikes ──────────────────────────────────────────────
    g.fillStyle(0x1e4a8a, 0.75);
    g.fillTriangle(cx, 0, cx - 24, 74, cx + 24, 74);          // center
    g.fillStyle(0x1a3f7a, 0.65);
    g.fillTriangle(cx - 58, 14, cx - 92, 82, cx - 22, 82);    // L1
    g.fillTriangle(cx + 58, 14, cx + 22, 82, cx + 92, 82);    // R1
    g.fillStyle(0x16346a, 0.55);
    g.fillTriangle(cx - 105, 30, cx - 148, 95, cx - 64, 95);  // L2
    g.fillTriangle(cx + 105, 30, cx + 64, 95, cx + 148, 95);  // R2

    // ── 2. Arms ─────────────────────────────────────────────────────────────
    g.fillStyle(0x0c1d3c, 0.95);
    g.fillRect(10,  112, 56, 188);   // left arm
    g.fillRect(254, 112, 56, 188);   // right arm

    // Crystal bands on arms
    g.fillStyle(0x2a5ca8, 0.75);
    for (const by of [142, 172, 202, 234]) {
      g.fillRect(8,   by, 60, 7);
      g.fillRect(252, by, 60, 7);
    }

    // ── 3. Torso (wide trapezoid via two triangle pairs) ────────────────────
    g.fillStyle(0x0a1830, 0.96);
    // Left half
    g.fillTriangle(cx - 120, 110, cx, 110, cx - 80, 310);
    g.fillTriangle(cx,       110, cx,  310, cx - 80, 310);
    // Right half
    g.fillTriangle(cx, 110, cx + 120, 110, cx + 80, 310);
    g.fillTriangle(cx, 110, cx +  80, 310, cx,       310);

    // Inner depth layer
    g.fillStyle(0x132848, 0.55);
    g.fillTriangle(cx - 82, 128, cx, 128, cx - 52, 292);
    g.fillTriangle(cx,      128, cx,  292, cx - 52, 292);
    g.fillTriangle(cx, 128, cx + 82, 128, cx + 52, 292);
    g.fillTriangle(cx, 128, cx + 52, 292, cx,       292);

    // Ice crack veins
    g.lineStyle(1.5, 0x6bb1ff, 0.3);
    g.lineBetween(cx - 28, 138, cx - 58, 195);
    g.lineBetween(cx - 58, 195, cx - 36, 248);
    g.lineBetween(cx - 36, 248, cx - 52, 288);
    g.lineBetween(cx + 18, 146, cx + 54, 208);
    g.lineBetween(cx + 54, 208, cx + 30, 256);
    g.lineBetween(cx - 6, 164, cx + 22, 228);
    g.lineBetween(cx + 22, 228, cx - 12, 280);
    g.lineBetween(cx - 68, 172, cx - 92, 212);
    g.lineBetween(cx + 68, 178, cx + 92, 215);
    g.lineBetween(cx - 14, 228, cx + 18, 260);

    // ── 4. Chest Core (tinted by palette when no generated asset) ───────────
    const coreY = 212;
    const cr   = 26;
    g.fillStyle(runConfig.palette.bossAura, 0.12);
    g.fillCircle(cx, coreY, cr + 18);
    g.fillStyle(runConfig.palette.bossAura, 0.22);
    g.fillCircle(cx, coreY, cr + 8);
    // Diamond (upper + lower triangle)
    g.fillStyle(runConfig.palette.projectileGlow, 0.92);
    g.fillTriangle(cx, coreY - cr, cx - Math.round(cr * 0.72), coreY, cx + Math.round(cr * 0.72), coreY);
    g.fillTriangle(cx - Math.round(cr * 0.72), coreY, cx + Math.round(cr * 0.72), coreY, cx, coreY + cr);
    // Inner facet
    g.fillStyle(0xd8eeff, 0.85);
    g.fillTriangle(cx, coreY - Math.round(cr * 0.55), cx - Math.round(cr * 0.42), coreY, cx + Math.round(cr * 0.42), coreY);
    // Bright center
    g.fillStyle(0xffffff, 1);
    g.fillCircle(cx, coreY, 5);

    // ── 5. Shoulder armor ───────────────────────────────────────────────────
    g.fillStyle(0x152e5c, 0.9);
    g.fillTriangle(cx - 120, 110, cx - 168, 82, cx - 76, 88);  // left pauldron
    g.fillTriangle(cx + 120, 110, cx + 76, 88, cx + 168, 82);  // right pauldron

    // Shoulder crystal spikes
    g.fillStyle(0x4a80cc, 0.85);
    g.fillTriangle(cx - 152, 98,  cx - 165, 62, cx - 132, 80);
    g.fillTriangle(cx - 132, 93,  cx - 144, 58, cx - 112, 80);
    g.fillTriangle(cx + 152, 98,  cx + 132, 80, cx + 165, 62);
    g.fillTriangle(cx + 132, 93,  cx + 112, 80, cx + 144, 58);

    // ── 6. Head / Helmet ────────────────────────────────────────────────────
    g.fillStyle(0x0c1c38, 0.97);
    // Crown
    g.fillTriangle(cx, 8, cx - 65, 44, cx + 65, 44);
    // Head block
    g.fillRect(cx - 72, 44, 144, 74);   // y 44→118
    // Helmet sides
    g.fillTriangle(cx - 72, 44, cx - 92, 88, cx - 72, 118);
    g.fillTriangle(cx + 72, 44, cx + 72, 118, cx + 92, 88);
    // Ridge crest
    g.fillStyle(0x1f3f7a, 0.85);
    g.fillTriangle(cx, 10, cx - 20, 50, cx + 20, 50);
    // Brow plate
    g.fillStyle(0x142a55, 0.9);
    g.fillRect(cx - 56, 60, 112, 18);
    // Visor cavity
    g.fillStyle(0x02060e, 1);
    g.fillRect(cx - 46, 70, 92, 30);

    // ── 7. Eyes ─────────────────────────────────────────────────────────────
    const ex = [cx - 22, cx + 22] as const;
    const ey = 84;
    for (const exi of ex) {
      g.fillStyle(0x1a4ccc, 0.35);  g.fillCircle(exi, ey, 18);
      g.fillStyle(0x3a92ff, 0.6);   g.fillCircle(exi, ey, 13);
      g.fillStyle(0x6bb1ff, 0.88);  g.fillCircle(exi, ey,  8);
      g.fillStyle(0xcde7ff, 1);     g.fillCircle(exi, ey,  4);
      g.fillStyle(0xffffff, 1);     g.fillCircle(exi, ey,  2);
    }

    // Nose ridge
    g.fillStyle(0x1f3f7a, 0.5);
    g.fillRect(cx - 4, 84, 8, 16);

    // ── 8. Claw hands ───────────────────────────────────────────────────────
    g.fillStyle(0x0c1d3c, 0.97);
    g.fillRect(8,   296, 60, 44);
    g.fillRect(252, 296, 60, 44);
    // Claw spikes downward
    g.fillStyle(0x2a5090, 0.9);
    for (let i = 0; i < 4; i++) {
      g.fillTriangle(14 + i * 15,  340, 20 + i * 15, 340, 17 + i * 15, 362);
      g.fillTriangle(258 + i * 15, 340, 264 + i * 15, 340, 261 + i * 15, 362);
    }

    // ── 9. Edge glow outline ────────────────────────────────────────────────
    g.lineStyle(2, 0x6bb1ff, 0.45);
    g.strokeTriangle(cx - 120, 110, cx - 168, 82, cx - 76, 88);
    g.strokeTriangle(cx + 120, 110, cx + 76, 88, cx + 168, 82);
    g.strokeTriangle(cx, 8, cx - 65, 44, cx + 65, 44);

    // ── 10. Frost base shadow ────────────────────────────────────────────────
    g.fillStyle(0x6bb1ff, 0.06);
    g.fillEllipse(cx, H + 2, W * 1.05, 28);

    g.generateTexture(key, W, H);
    g.destroy();
    return key;
  }

  update(time: number, delta: number = 16, playerX: number = BOSS.centerX) {
    if (this.hp <= 0) return;
    this.playerX = playerX;

    this.updateMovement(time, delta);
    this.maybeAdvancePhase();

    if (this.state !== "idle") return;
    if (time < this.nextActionAt) return;

    const attack = this.pickAttack();
    this.runAttack(attack, time);
  }

  // ─── Movement ─────────────────────────────────────────────────────────────

  /**
   * Full 2D locomotion — boss moves diagonally, not just left/right.
   *
   * bossParams.monsterAggression  – how hard the boss pursues
   * bossParams.bossMovementSpeed  – overall velocity multiplier
   * bossParams.bossMovementChaos  – randomness of movement targets (0=smooth, 0.9=frantic)
   */
  private updateMovement(time: number, delta: number) {
    const dt         = delta / 1000;
    const aggression = bossParams.monsterAggression + runConfig.bossConfig.aggressionBias;
    const speedMult  = bossParams.bossMovementSpeed;
    const chaos      = Math.max(0, Math.min(0.9, bossParams.bossMovementChaos + runConfig.bossConfig.movementChaosBias));
    const { leftBound, rightBound } = runConfig.arenaConfig;

    // ── Chaos: pick a new random 2D target on a timer ───────────────────────
    if (chaos > 0.05) {
      const interval = Math.max(400, 2800 * (1 - chaos));
      if (time > this.chaosNextChangeAt) {
        this.chaosNextChangeAt = time + interval + Math.random() * 300;
        const margin = BOSS.width * 0.45;
        const randX  = Phaser.Math.Between(leftBound + margin, rightBound - margin);
        const randY  = Phaser.Math.Between(this.baseY - 60, this.baseY + 80);
        // Higher chaos → bias toward player X; Y is always random for unpredictability
        this.chaosTarget   = Phaser.Math.Linear(randX, this.playerX, Math.min(chaos, 0.6));
        this.chaostargetY  = randY;
      }
    }

    // ── X target ────────────────────────────────────────────────────────────
    let baseTargetX: number;

    if (this.phase === 1) {
      baseTargetX = BOSS.centerX + Math.sin((time / 5800) * Math.PI * 2) * 175;
    } else if (this.phase === 2) {
      const drift        = BOSS.centerX + Math.sin((time / 3600) * Math.PI * 2) * 210;
      const dashInterval = 5500 / aggression;
      if (time - this.lastDashAt > dashInterval) this.lastDashAt = time;
      const dashActive   = (time - this.lastDashAt) < 2500;
      baseTargetX        = dashActive ? this.playerX : drift;
    } else {
      baseTargetX = this.playerX;
    }

    const targetX = Phaser.Math.Clamp(
      Phaser.Math.Linear(baseTargetX, this.chaosTarget, chaos > 0.05 ? chaos * 0.55 : 0),
      leftBound  + BOSS.width * 0.45,
      rightBound - BOSS.width * 0.45
    );

    // ── Y target — diagonal sweep patterns ──────────────────────────────────
    let baseTargetY: number;

    if (this.phase === 1) {
      // Gentle diagonal bob — Y sine is offset by 90° from X so path is elliptical
      baseTargetY = this.baseY + Math.sin((time / 5800 + 0.25) * Math.PI * 2) * 45;
    } else if (this.phase === 2) {
      // Faster, wider diagonal sweeps — two overlapping sine frequencies for figure-8
      const y1 = Math.sin((time / 3400) * Math.PI * 2) * 65;
      const y2 = Math.sin((time / 1800) * Math.PI * 2) * 25;
      baseTargetY = this.baseY + y1 + y2;
    } else {
      // Phase 3: dive toward mid-arena then pull back — relentless pressure
      const dive = Math.sin((time / 1600) * Math.PI * 2) * 90 * aggression;
      baseTargetY = this.baseY + dive;
    }

    const targetY = Phaser.Math.Clamp(
      Phaser.Math.Linear(baseTargetY, this.chaostargetY, chaos > 0.05 ? chaos * 0.45 : 0),
      this.baseY - 70,          // never fly off the top
      this.baseY + 110          // never drop too close to player
    );

    // ── Apply movement ───────────────────────────────────────────────────────
    const baseSpeedsX = [80,  145, 230] as const;
    const baseSpeedsY = [50,  95,  170] as const;
    const speedX = baseSpeedsX[this.phase - 1] * aggression * speedMult;
    const speedY = baseSpeedsY[this.phase - 1] * aggression * speedMult;

    const dx = targetX - this.currentX;
    const dy = targetY - this.currentY;

    this.currentX = Math.abs(dx) > speedX * dt
      ? this.currentX + Math.sign(dx) * speedX * dt : targetX;
    this.currentY = Math.abs(dy) > speedY * dt
      ? this.currentY + Math.sign(dy) * speedY * dt : targetY;

    // Mirror sprite to face movement direction
    if (dx < -3) this.sprite.setFlipX(false);
    else if (dx > 3) this.sprite.setFlipX(true);

    // Apply position — floatOffset adds the idle bob on top of dynamic position
    const displayY    = this.currentY + this.floatOffset;
    this.sprite.x     = this.currentX;
    this.sprite.y     = displayY;
    this.aura.x       = this.currentX;
    this.aura.y       = displayY;
  }

  private makeBossCutoutTexture(sourceKey: string): string {
    const cutoutKey = `${sourceKey}-cutout`;
    if (this.scene.textures.exists(cutoutKey)) return cutoutKey;

    const texture = this.scene.textures.get(sourceKey);
    const source = texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const width = source.width;
    const height = source.height;
    if (!width || !height) return sourceKey;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return sourceKey;

    ctx.drawImage(source, 0, 0);
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;

    const cornerSamples = [
      0,
      (width - 1) * 4,
      ((height - 1) * width) * 4,
      ((height - 1) * width + width - 1) * 4,
    ];
    const bg = cornerSamples.reduce(
      (acc, idx) => {
        acc.r += data[idx];
        acc.g += data[idx + 1];
        acc.b += data[idx + 2];
        return acc;
      },
      { r: 0, g: 0, b: 0 },
    );
    bg.r /= cornerSamples.length;
    bg.g /= cornerSamples.length;
    bg.b /= cornerSamples.length;

    const visited = new Uint8Array(width * height);
    const queue: number[] = [];

    const enqueue = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const pixel = y * width + x;
      if (visited[pixel]) return;
      visited[pixel] = 1;
      queue.push(pixel);
    };

    for (let x = 0; x < width; x++) {
      enqueue(x, 0);
      enqueue(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      enqueue(0, y);
      enqueue(width - 1, y);
    }

    const isBackground = (pixel: number) => {
      const idx = pixel * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a === 0) return true;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const colorDistance = Math.hypot(r - bg.r, g - bg.g, b - bg.b);
      return colorDistance < 58 || max < 28 || (max < 62 && max - min < 30);
    };

    while (queue.length) {
      const pixel = queue.shift()!;
      if (!isBackground(pixel)) continue;

      data[pixel * 4 + 3] = 0;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      enqueue(x + 1, y);
      enqueue(x - 1, y);
      enqueue(x, y + 1);
      enqueue(x, y - 1);
    }

    ctx.putImageData(image, 0, 0);
    this.scene.textures.addCanvas(cutoutKey, canvas);
    return cutoutKey;
  }

  private maybeAdvancePhase() {
    const ratio = this.hp / this.maxHp;
    let target: BossPhase = 1;
    if (ratio <= PHASES.enrageHpRatio) target = 3;
    else if (ratio <= PHASES.phase2HpRatio) target = 2;

    if (target !== this.phase) {
      this.phase = target;
      this.applyPhaseTint();
      const flashColor = target === 3 ? [255, 90, 130] : [180, 200, 255];
      this.scene.cameras.main.flash(260, flashColor[0], flashColor[1], flashColor[2]);
      this.scene.cameras.main.shake(220, 0.006);
      eventBus.emit(GameEvent.PhaseChange, this.phase);
    }
  }

  private applyPhaseTint() {
    if (this.phase === 1) {
      this.sprite.clearTint();
      this.aura.setFillStyle(0x3a92ff, 0.12);
    } else if (this.phase === 2) {
      this.sprite.setTint(0xc0b0ff);   // purple frost
      this.aura.setFillStyle(0x8866ff, 0.18);
    } else {
      this.sprite.setTint(0xff88aa);   // enrage: hot-pink frost
      this.aura.setFillStyle(0xff4477, 0.22);
    }
  }

  private pickAttack(): AttackType {
    const weights = runConfig.bossConfig.attackWeights[this.phase];
    const pool: { a: AttackType; w: number }[] = [
      { a: "ice_shards" as AttackType, w: weights.ice_shards },
      { a: "frost_breath" as AttackType, w: weights.frost_breath },
      { a: "ground_slam" as AttackType, w: weights.ground_slam },
    ].filter((entry) => entry.w > 0);

    const total = pool.reduce((acc, p) => acc + p.w, 0);
    let r = Math.random() * total;
    for (const p of pool) {
      r -= p.w;
      if (r <= 0) return p.a;
    }
    return pool[0].a;
  }

  private runAttack(attack: AttackType, time: number) {
    this.state = "active";

    if (attack === "ice_shards") this.runIceShards(time);
    else if (attack === "frost_breath") this.runFrostBreath();
    else this.runGroundSlam();
  }

  private endAttack(activeMs: number) {
    const phaseBase =
      this.phase === 1
        ? BOSS_TUNING.baseAttackIntervalMs
        : this.phase === 2
        ? BOSS_TUNING.phase2AttackIntervalMs
        : BOSS_TUNING.enrageAttackIntervalMs;
    const interval = Math.max(350, phaseBase / (bossParams.attackFrequency * runConfig.bossConfig.attackIntervalMultiplier));

    this.scene.time.delayedCall(activeMs, () => {
      this.state = "recover";
      this.scene.time.delayedCall(BOSS_TUNING.recoverMs, () => {
        this.state = "idle";
        this.nextActionAt = this.scene.time.now + interval;
      });
    });
  }

  /** Public entry-point for the calibration scene to trigger a slow ice-shard attack */
  spawnCalibrationShard() {
    this.spawnIceShard();
  }

  private runIceShards(_time: number) {
    const count =
      this.phase === 1
        ? BOSS_TUNING.iceShardCountP1
        : this.phase === 2
        ? BOSS_TUNING.iceShardCountP2
        : BOSS_TUNING.iceShardCountEnrage;
    const totalCount = count + runConfig.bossConfig.shardCountBonus;

    let totalActiveMs = 0;
    const warningMs = bossParams.warningDurationMs;
    const fallMs = ICE_SHARD.fallDurationMs / bossParams.projectileSpeed;
    for (let i = 0; i < totalCount; i++) {
      const delay = i * ICE_SHARD.spawnGapMs;
      this.scene.time.delayedCall(delay, () => this.spawnIceShard());
      totalActiveMs = delay + warningMs + fallMs;
    }
    this.endAttack(totalActiveMs + 100);
  }

  private spawnIceShard() {
    const { leftBound, rightBound, hazardSnapPoints } = runConfig.arenaConfig;
    // 60 % chance the shard targets the player's area; 40 % fully random
    const smart = Math.random() < 0.6;
    const rawTargetX = smart
      ? Phaser.Math.Clamp(
          this.playerX + Phaser.Math.Between(-90, 90),
          leftBound + 40,
          rightBound - 40
        )
      : Phaser.Math.Between(leftBound + 40, rightBound - 40);
    const targetX = hazardSnapPoints.reduce((best, current) => (
      Math.abs(current - rawTargetX) < Math.abs(best - rawTargetX) ? current : best
    ), hazardSnapPoints[0] ?? rawTargetX);
    const groundY = ARENA.groundY + 20;
    const warningMs = bossParams.warningDurationMs;

    const { warningMarker } = runConfig.palette;
    const warning = this.scene.add
      .ellipse(targetX, groundY, 80, 18, warningMarker, 0.6)
      .setStrokeStyle(2, 0xffffff, 0.8)
      .setDepth(4);

    this.scene.tweens.add({
      targets: warning,
      alpha: { from: 0.3, to: 0.85 },
      yoyo: true,
      duration: warningMs / 2,
      repeat: 0,
      onComplete: () => {
        warning.destroy();
        this.dropShard(targetX, groundY);
      },
    });
  }

  private dropShard(targetX: number, groundY: number) {
    // Start Y tracks the boss's bottom edge — if boss dove lower, shards start lower too
    const startY   = Math.min(this.currentY + BOSS.height / 2, ARENA.groundY - 150);
    const fallDist = groundY - startY;
    const fallMs   = Math.max(180, (fallDist / (BOSS.height * 1.2)) * ICE_SHARD.fallDurationMs / bossParams.projectileSpeed);

    const spread = bossParams.projectileAngleSpread; // 0–0.55 radians
    const angle  = (Math.random() * 2 - 1) * spread;
    const endX   = Phaser.Math.Clamp(
      targetX + Math.tan(angle) * fallDist,
      runConfig.arenaConfig.leftBound + 20,
      runConfig.arenaConfig.rightBound - 20
    );

    const { projectileFill, projectileGlow } = runConfig.palette;
    const shard = this.scene.add
      .rectangle(targetX, startY, ICE_SHARD.width, ICE_SHARD.height, projectileFill, 0.95)
      .setStrokeStyle(2, projectileGlow, 1)
      .setRotation(angle)
      .setDepth(7);

    this.scene.registerHazard?.(shard, ICE_SHARD.damage, "ice_shards");

    this.scene.tweens.add({
      targets: shard,
      x: endX,
      y: groundY,
      duration: fallMs,
      ease: "Quad.easeIn",
      onComplete: () => {
        this.scene.tweens.add({
          targets: shard,
          alpha: 0,
          duration: 220,
          onComplete: () => shard.destroy(),
        });
      },
    });
  }

  private runFrostBreath() {
    // Breathe toward the player's side
    const side: "left" | "right" = this.playerX < this.currentX ? "left" : "right";
    const repeats = runConfig.bossConfig.breathRepeats;
    for (let i = 0; i < repeats; i++) {
      this.scene.time.delayedCall(i * 260, () => this.scene.spawnBreathZone?.(side));
    }
    const total = FROST_BREATH.telegraphMs + FROST_BREATH.activeMs + FROST_BREATH.fadeOutMs + (repeats - 1) * 260;
    this.endAttack(total + 100);
  }

  private runGroundSlam() {
    const originX = this.currentX;
    const repeats = runConfig.bossConfig.slamRepeats;
    for (let i = 0; i < repeats; i++) {
      this.scene.time.delayedCall(i * 180, () => {
        this.scene.spawnShockwave?.(originX, -1);
        this.scene.spawnShockwave?.(originX, 1);
      });
    }
    const arenaSpan = runConfig.arenaConfig.rightBound - runConfig.arenaConfig.leftBound;
    const effectiveSpeed = GROUND_SLAM.shockwaveSpeed * bossParams.projectileSpeed;
    const travelMs = (arenaSpan / 2 / effectiveSpeed) * 1000;
    this.endAttack(GROUND_SLAM.telegraphMs + travelMs + 100 + (repeats - 1) * 180);
  }

  setSkin(textureKey: string) {
    this.sprite.setTexture(this.makeBossCutoutTexture(textureKey));
    this.sprite.setDisplaySize(BOSS.width, BOSS.height);
  }
}
