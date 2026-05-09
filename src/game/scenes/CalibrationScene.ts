import Phaser from "phaser";
import { Player } from "../entities/Player";
import { Boss } from "../entities/Boss";
import {
  ARENA,
  BOSS,
  GAME_WIDTH,
  GAME_HEIGHT,
} from "../constants";
import { eventBus, GameEvent, CalibrationResult } from "../eventBus";
import { runConfig } from "../runConfig";

// Boss HP: dies in exactly 7–8 hits (PROJECTILE.damage = 18 → 7×18=126, 8×18=144)
const CALIB_BOSS_HP      = 130;
const CALIB_DURATION_MS  = 15_000;
const CALIB_ATTACK_INTERVAL_MS = 3500;

type CalibrationProjectile = {
  rect: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  damage: number;
  width: number;
  height: number;
};

type SpawnProjectilePayload = {
  x: number;
  y: number;
  angle: number;
  damage: number;
  speed: number;
  width: number;
  height: number;
};

export class CalibrationScene extends Phaser.Scene {
  private player!: Player;
  private boss!: Boss;
  private playerFootGlow?: Phaser.GameObjects.Ellipse;

  // Projectiles tracked in this scene
  private projectiles: CalibrationProjectile[] = [];

  // Stats we collect
  private shotsFired     = 0;
  private shotsHit       = 0;
  private dodgeAttempts  = 0;
  private positionSamples: number[] = [];
  private positionSampler: number | null = null;

  private startedAt   = 0;
  private finished    = false;
  private bossKilled  = false;
  private lastAttackAt = 0;

  private timerText!: Phaser.GameObjects.Text;
  private hitsText!:  Phaser.GameObjects.Text;

  constructor() {
    super({ key: "CalibrationScene" });
  }

  // ── Preload generated assets so the calibration scene matches the main game ──
  preload() {
    if (runConfig.assets.backgroundUrl && !this.textures.exists("generated-bg")) {
      this.load.image("generated-bg", runConfig.assets.backgroundUrl);
    }
    if (runConfig.assets.bossSplashUrl && !this.textures.exists("generated-boss")) {
      this.load.image("generated-boss", runConfig.assets.bossSplashUrl);
    }
    if (runConfig.assets.characterUrl && !this.textures.exists("generated-char")) {
      this.load.image("generated-char", runConfig.assets.characterUrl);
    }
  }

  create() {
    this.startedAt = this.time.now;
    this.cameras.main.setBackgroundColor("#04060f");

    // Use generated background if available, otherwise procedural
    if (runConfig.assets.usingGenerated && this.textures.exists("generated-bg")) {
      this.drawGeneratedBackdrop();
    } else {
      this.drawBackdrop();
    }
    this.spawnSnowfall();

    // Use generated character texture if available
    const charTex = this.textures.exists("generated-char") ? "generated-char" : undefined;
    this.player = new Player(this, charTex);

    if (charTex) {
      const glowColor = runConfig.palette.playerBullet;
      this.playerFootGlow = this.add
        .ellipse(this.player.body.x, this.player.body.y + 26, 70, 20, glowColor, 0.25)
        .setDepth(9);
      this.tweens.add({
        targets: this.playerFootGlow,
        alpha: { from: 0.15, to: 0.4 },
        scaleX: { from: 0.85, to: 1.1 },
        yoyo: true, repeat: -1, duration: 900, ease: "Sine.easeInOut",
      });
    }

    this.boss   = new Boss(this, CALIB_BOSS_HP);

    // Tint boss 70% so it reads as "calibration mode"
    (this.boss as unknown as { sprite: Phaser.GameObjects.Image }).sprite?.setAlpha(0.75);

    // ── HUD ──────────────────────────────────────────────────────────────────
    this.timerText = this.add
      .text(GAME_WIDTH / 2, 18, "CALIBRATION  10s", {
        fontFamily: "monospace",
        fontSize: "22px",
        color: "#7ecfff",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(30);

    this.hitsText = this.add
      .text(GAME_WIDTH / 2, 50, "Hits: 0  Shots: 0", {
        fontFamily: "monospace",
        fontSize: "16px",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(30);

    // ── Intro banner (fades after 2 s) ────────────────────────────────────────
    const banner = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 60, "CALIBRATION ROUND", {
        fontFamily: "monospace",
        fontSize: "42px",
        color: "#7ecfff",
        stroke: "#000000",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(40);

    const sub = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 8, "Defeat the boss in 10 seconds!", {
        fontFamily: "monospace",
        fontSize: "20px",
        color: "#aaddff",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(40);

    this.tweens.add({
      targets: [banner, sub],
      alpha: 0,
      delay: 2000,
      duration: 600,
    });

    // ── Position sampling every 400 ms ───────────────────────────────────────
    this.positionSampler = window.setInterval(() => {
      if (this.finished) return;
      const norm = (this.player.body.x - ARENA.leftBound) / (ARENA.rightBound - ARENA.leftBound);
      this.positionSamples.push(Math.max(0, Math.min(1, norm)));
    }, 400);

    // ── Listen for dodge attempts ─────────────────────────────────────────────
    eventBus.on(GameEvent.DodgeAttempt, this.onDodgeAttempt, this);

    // Boss defeat is recorded, but calibration still runs the full window.
    eventBus.once(GameEvent.BossDefeated, this.onBossDefeated, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  private onDodgeAttempt = () => { this.dodgeAttempts++; };

  private onBossDefeated = () => {
    if (!this.finished) this.bossKilled = true;
  };

  update(time: number, delta: number) {
    if (this.finished) return;

    const elapsed   = time - this.startedAt;
    const remaining = Math.max(0, Math.ceil((CALIB_DURATION_MS - elapsed) / 1000));
    this.timerText.setText(`CALIBRATION  ${remaining}s`);
    this.hitsText.setText(`Hits: ${this.shotsHit}  Shots: ${this.shotsFired}`);

    if (elapsed >= CALIB_DURATION_MS) {
      this.endCalibration();
      return;
    }

    this.player.update(time);
    this.boss.update(time, delta, this.player.body.x);

    if (this.playerFootGlow) {
      this.playerFootGlow.x = this.player.body.x;
      this.playerFootGlow.y = this.player.body.y + 28;
    }

    // Slow periodic attack
    if (time - this.lastAttackAt > CALIB_ATTACK_INTERVAL_MS) {
      this.lastAttackAt = time;
      this.boss.spawnCalibrationShard();
    }

    this.moveProjectiles(delta);
  }

  // ── Projectile lifecycle ──────────────────────────────────────────────────

  spawnPlayerProjectile = (payload: SpawnProjectilePayload) => {
    this.shotsFired++;
    const vx = Math.sin(payload.angle) * payload.speed;
    const vy = -Math.cos(payload.angle) * payload.speed;
    const p = this.add
      .rectangle(payload.x, payload.y, payload.width, payload.height, runConfig.palette.playerBullet, 1)
      .setStrokeStyle(1, runConfig.palette.projectileGlow, 1)
      .setRotation(payload.angle)
      .setDepth(8);
    this.projectiles.push({
      rect: p,
      vx,
      vy,
      damage: payload.damage,
      width: payload.width,
      height: payload.height,
    });
  };

  private moveProjectiles(delta: number) {
    const dt = delta / 1000;
    const bossRect = new Phaser.Geom.Rectangle(
      this.boss.currentX - BOSS.width / 2,
      this.boss.currentY - BOSS.height / 2,
      BOSS.width,
      BOSS.height
    );

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const rect = p.rect;
      if (!rect.active) { this.projectiles.splice(i, 1); continue; }

      rect.x += p.vx * dt;
      rect.y += p.vy * dt;

      if (rect.y + p.height < 0 || rect.x < -p.width || rect.x > GAME_WIDTH + p.width) {
        rect.destroy();
        this.projectiles.splice(i, 1);
        continue;
      }

      const pRect = new Phaser.Geom.Rectangle(
        rect.x - p.width / 2,
        rect.y - p.height / 2,
        p.width,
        p.height
      );
      if (Phaser.Geom.Intersects.RectangleToRectangle(pRect, bossRect)) {
        this.shotsHit++;
        this.boss.takeDamage(p.damage);
        eventBus.emit(GameEvent.ShotHit);
        rect.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ── End of calibration ─────────────────────────────────────────────────────

  private cleanup() {
    if (this.positionSampler !== null) {
      clearInterval(this.positionSampler);
      this.positionSampler = null;
    }
    eventBus.off(GameEvent.DodgeAttempt, this.onDodgeAttempt, this);
    eventBus.off(GameEvent.BossDefeated, this.onBossDefeated, this);
  }

  private endCalibration() {
    if (this.finished) return;
    this.finished = true;
    this.cleanup();

    const result: CalibrationResult = {
      shotsFired:      this.shotsFired,
      shotsHit:        this.shotsHit,
      dodgeAttempts:   this.dodgeAttempts,
      positionSamples: [...this.positionSamples],
      durationMs:      this.time.now - this.startedAt,
      bossKilled:      this.bossKilled,
    };

    this.cameras.main.flash(300, 100, 200, 255, false);
    this.time.delayedCall(400, () => {
      this.cameras.main.fadeOut(400, 4, 6, 15);
    });
    this.time.delayedCall(850, () => {
      eventBus.emit(GameEvent.CalibrationDone, result);
    });
  }

  // ── Hazard stubs (Boss calls these; unused in calibration) ────────────────
  registerHazard(rect: Phaser.GameObjects.Rectangle) { rect.destroy(); }
  spawnBreathZone() {}
  spawnShockwave()  {}

  // ── Backdrop helpers (mirrors GameScene) ──────────────────────────────────

  private drawGeneratedBackdrop() {
    const img = this.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "generated-bg")
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(0);
    img.setAlpha(0.7);
  }

  private drawBackdrop() {
    const g = this.add.graphics().setDepth(0);
    g.fillGradientStyle(0x04060f, 0x04060f, 0x06112a, 0x06112a, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    g.fillStyle(0x0d1530, 1);
    g.fillRect(0, ARENA.groundY, GAME_WIDTH, GAME_HEIGHT - ARENA.groundY);
    g.lineStyle(2, 0x1a3a6a, 0.6);
    g.lineBetween(0, ARENA.groundY, GAME_WIDTH, ARENA.groundY);
    ([[140], [GAME_WIDTH - 140]] as number[][]).forEach(([x]) => {
      g.fillStyle(0x0a1628, 1);
      g.fillRect(x - 30, ARENA.groundY - 220, 60, 220);
      g.fillStyle(0x1a3a6a, 0.5);
      g.fillRect(x - 30, ARENA.groundY - 220, 60, 4);
    });
  }

  private spawnSnowfall() {
    const particles = this.add.particles(0, 0, undefined, {
      x: { min: 0, max: GAME_WIDTH },
      y: { min: -10, max: 0 },
      speedY: { min: 30, max: 90 },
      speedX: { min: -20, max: 20 },
      scale: { min: 0.5, max: 1.8 },
      alpha: { min: 0.2, max: 0.7 },
      lifespan: 8000,
      quantity: 1,
      frequency: 60,
      tint: [0xaad4ff, 0xddeeff, 0xffffff],
    });
    particles.setDepth(25);
  }
}
