import Phaser from "phaser";
import { Player } from "../entities/Player";
import { Boss } from "../entities/Boss";
import {
  ARENA,
  BOSS,
  FROST_BREATH,
  GAME_HEIGHT,
  GAME_WIDTH,
  GROUND_SLAM,
} from "../constants";
import { DirectorActionPayload, eventBus, GameEvent, AttackType, GeneratedAssetsUpdatePayload } from "../eventBus";
import { bossParams } from "../bossParams";
import { runConfig } from "../runConfig";
import { telemetry } from "../telemetry";

type Hazard = { rect: Phaser.GameObjects.Rectangle; damage: number; type: AttackType; hit: boolean };
type PlayerProjectile = {
  rect: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  damage: number;
  pierce: number;
};

type BreathZone = {
  rect: Phaser.GameObjects.Rectangle;
  endsAt: number;
  active: boolean;
};

type Shockwave = {
  rect: Phaser.GameObjects.Rectangle;
  direction: -1 | 1;
  consumed: boolean;
};
type CoverObject = {
  rect: Phaser.GameObjects.Rectangle;
  hp: number;
  maxHp: number;
  visual?: Phaser.GameObjects.Graphics;
};
type BoostZone = {
  rect: Phaser.GameObjects.Rectangle;
  speedMultiplier: number;
};
type SafeZone = {
  rect: Phaser.GameObjects.Rectangle;
  visual: Phaser.GameObjects.Ellipse;
  rings: Phaser.GameObjects.Ellipse[];
  endsAt: number;
};
type ShieldPickup = {
  rect: Phaser.GameObjects.Ellipse;
  core: Phaser.GameObjects.Ellipse;
  amount: number;
  expiresAt: number;
};
type WeakPoint = {
  circle: Phaser.GameObjects.Ellipse;
  endsAt: number;
  damageMultiplier: number;
};

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private boss!: Boss;
  /** Colored glow ring at player's feet — only shown when using a generated character asset */
  private playerFootGlow?: Phaser.GameObjects.Ellipse;

  private projectiles: PlayerProjectile[] = [];
  private hazards: Hazard[] = [];
  private breathZones: BreathZone[] = [];
  private shockwaves: Shockwave[] = [];
  private coverObjects: CoverObject[] = [];
  private boostZones: BoostZone[] = [];
  private safeZones: SafeZone[] = [];
  private shieldPickups: ShieldPickup[] = [];
  private weakPoint: WeakPoint | null = null;
  private playerShield = 0;

  private startedAt = 0;
  private finished = false;

  /** Keeps a reference to the current background image so we can crossfade it out */
  private backdropImg: Phaser.GameObjects.Image | null = null;
  private bgSwapCounter = 0;

  private onBossDefeated = () => this.endRun(true);
  private onPlayerDefeated = () => this.endRun(false);
  private onBackgroundUpdated = (url: string) => this.crossfadeBackground(url);
  private onGeneratedAssetsUpdated = (payload: GeneratedAssetsUpdatePayload) => this.applyGeneratedAssets(payload);
  private onDirectorActionIssued = (payload: DirectorActionPayload) => this.applyDirectorAction(payload);

  constructor() {
    super({ key: "GameScene" });
  }

  preload() {
    if (runConfig.assets.backgroundUrl) {
      this.load.image("generated-bg", runConfig.assets.backgroundUrl);
    }
    if (runConfig.assets.bossSplashUrl) {
      this.load.image("generated-boss", runConfig.assets.bossSplashUrl);
    }
    if (runConfig.assets.characterUrl) {
      this.load.image("generated-char", runConfig.assets.characterUrl);
    }
  }

  create() {
    this.startedAt = this.time.now;
    this.cameras.main.setBackgroundColor("#04060f");

    if (runConfig.assets.usingGenerated && this.textures.exists("generated-bg")) {
      this.drawGeneratedBackdrop();
    } else {
      this.drawBackdrop();
    }
    this.spawnArenaProps();
    this.spawnSnowfall();

    const charTex = this.textures.exists("generated-char") ? "generated-char" : undefined;
    this.player = new Player(this, charTex);

    // Foot glow marks the player clearly when using a generated (large, potentially dark) asset
    if (charTex) {
      const glowColor = runConfig.palette.playerBullet;
      this.playerFootGlow = this.add
        .ellipse(this.player.body.x, this.player.body.y + 26, 70, 20, glowColor, 0.25)
        .setDepth(9);
      // Pulse the glow
      this.tweens.add({
        targets: this.playerFootGlow,
        alpha: { from: 0.15, to: 0.4 },
        scaleX: { from: 0.85, to: 1.1 },
        yoyo: true,
        repeat: -1,
        duration: 900,
        ease: "Sine.easeInOut",
      });
    }

    this.boss = new Boss(this);
    this.player.addUltimateCharge(0);

    // Feed live player X into the telemetry movement sampler
    telemetry.setPlayerPositionProvider(() => this.player.body.x);

    eventBus.emit(GameEvent.PlayerHpChange, this.player.hp);
    eventBus.emit(GameEvent.BossHpChange, this.boss.hp / this.boss.maxHp);
    eventBus.emit(GameEvent.PhaseChange, this.boss.phase);

    eventBus.on(GameEvent.BossDefeated, this.onBossDefeated);
    eventBus.on(GameEvent.PlayerDefeated, this.onPlayerDefeated);
    eventBus.on(GameEvent.BackgroundUpdated, this.onBackgroundUpdated);
    eventBus.on(GameEvent.GeneratedAssetsUpdated, this.onGeneratedAssetsUpdated);
    eventBus.on(GameEvent.DirectorActionIssued, this.onDirectorActionIssued);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      eventBus.off(GameEvent.BossDefeated, this.onBossDefeated);
      eventBus.off(GameEvent.PlayerDefeated, this.onPlayerDefeated);
      eventBus.off(GameEvent.BackgroundUpdated, this.onBackgroundUpdated);
      eventBus.off(GameEvent.GeneratedAssetsUpdated, this.onGeneratedAssetsUpdated);
      eventBus.off(GameEvent.DirectorActionIssued, this.onDirectorActionIssued);
    });
  }

  update(time: number, delta: number) {
    if (this.finished) return;

    this.player.update(time);
    this.boss.update(time, delta, this.player.body.x);

    // Keep foot glow centered under the player
    if (this.playerFootGlow) {
      this.playerFootGlow.x = this.player.body.x;
      this.playerFootGlow.y = this.player.body.y + 28;
    }
    if (this.weakPoint) {
      this.weakPoint.circle.x = this.boss.currentX;
      this.weakPoint.circle.y = this.boss.currentY - 24;
    }

    this.updateProjectiles();
    this.updateHazards(time);
    this.updateBreathZones(time);
    this.updateShockwaves(time);
    this.updateBoostZones();
    this.updateDirectorObjects(time);
  }

  spawnPlayerProjectile = (payload: {
    x: number;
    y: number;
    angle: number;
    damage: number;
    pierce: number;
    speed: number;
    width: number;
    height: number;
  }) => {
    const { playerBullet, projectileGlow } = runConfig.palette;
    const vx = Math.sin(payload.angle) * payload.speed;
    const vy = -Math.cos(payload.angle) * payload.speed;
    const p = this.add
      .rectangle(payload.x, payload.y, payload.width, payload.height, playerBullet, 1)
      .setStrokeStyle(1, projectileGlow, 1)
      .setRotation(payload.angle)
      .setDepth(8);
    this.projectiles.push({ rect: p, vx, vy, damage: payload.damage, pierce: payload.pierce });
  };

  registerHazard = (rect: Phaser.GameObjects.Rectangle, damage: number, type: AttackType) => {
    this.hazards.push({ rect, damage, type, hit: false });
  };

  spawnBreathZone = (side: "left" | "right") => {
    const { leftBound, rightBound } = runConfig.arenaConfig;
    const x = side === "left" ? leftBound + FROST_BREATH.width / 2 : rightBound - FROST_BREATH.width / 2;
    const y = ARENA.groundY + FROST_BREATH.yOffsetFromGround;

    const { areaEffect, playerBullet } = runConfig.palette;
    const zone = this.add
      .rectangle(x, y, FROST_BREATH.width, FROST_BREATH.height, areaEffect, 0.0)
      .setStrokeStyle(2, playerBullet, 0.7)
      .setDepth(3);

    this.tweens.add({
      targets: zone,
      alpha: 0.18,
      yoyo: true,
      repeat: 1,
      duration: FROST_BREATH.telegraphMs / 4,
    });

    this.time.delayedCall(FROST_BREATH.telegraphMs, () => {
      zone.setFillStyle(areaEffect, 0.45);
      const z: BreathZone = { rect: zone, endsAt: this.time.now + FROST_BREATH.activeMs, active: true };
      this.breathZones.push(z);

      this.tweens.add({
        targets: zone,
        alpha: { from: 0.45, to: 0.55 },
        yoyo: true,
        duration: 300,
        repeat: -1,
      });
    });
  };

  spawnShockwave = (originX: number, direction: -1 | 1) => {
    const y = ARENA.groundY + GROUND_SLAM.yOffsetFromGround;

    const { shockwave } = runConfig.palette;
    const marker = this.add
      .rectangle(originX, y, 220, 8, shockwave, 0.7)
      .setStrokeStyle(1, 0xffffff, 0.9)
      .setDepth(3);

    this.tweens.add({
      targets: marker,
      alpha: { from: 0.3, to: 0.85 },
      yoyo: true,
      repeat: 2,
      duration: GROUND_SLAM.telegraphMs / 6,
      onComplete: () => marker.destroy(),
    });

    this.time.delayedCall(GROUND_SLAM.telegraphMs, () => {
      const sw = this.add
        .rectangle(originX, y, GROUND_SLAM.shockwaveWidth, GROUND_SLAM.shockwaveHeight, shockwave, 0.85)
        .setStrokeStyle(2, 0xffffff, 1)
        .setDepth(7);

      this.shockwaves.push({ rect: sw, direction, consumed: false });
      this.cameras.main.shake(160, 0.006);
    });
  };

  private updateProjectiles() {
    const dt = this.game.loop.delta / 1000;
    // Hitbox follows the boss in both X and Y as it moves diagonally
    const bossBounds = new Phaser.Geom.Rectangle(
      this.boss.currentX - BOSS.width / 2,
      this.boss.currentY - BOSS.height / 2,
      BOSS.width,
      BOSS.height
    );

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.rect.x += p.vx * dt;
      p.rect.y += p.vy * dt;

      const weakPointHit = this.weakPoint && this.time.now <= this.weakPoint.endsAt
        ? Phaser.Math.Distance.Between(p.rect.x, p.rect.y, this.weakPoint.circle.x, this.weakPoint.circle.y) <= this.weakPoint.circle.width / 2
        : false;
      const hit = weakPointHit || Phaser.Geom.Rectangle.Contains(bossBounds, p.rect.x, p.rect.y);
      if (hit) {
        eventBus.emit(GameEvent.ShotHit);
        const damage = weakPointHit && this.weakPoint
          ? Math.round(p.damage * this.weakPoint.damageMultiplier)
          : p.damage;
        this.boss.takeDamage(damage);
        if (weakPointHit) {
          this.boss.stagger(950);
          this.clearWeakPoint();
        }
        this.player.addUltimateCharge(runConfig.weaponConfig.ultimateGainOnHit);
        if (p.pierce > 0) {
          p.pierce -= 1;
          p.rect.setAlpha(Math.max(0.45, p.rect.alpha - 0.2));
        } else {
          p.rect.destroy();
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.rect.y < -20 || p.rect.x < -40 || p.rect.x > GAME_WIDTH + 40) {
        p.rect.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private playerRect(): Phaser.Geom.Rectangle {
    const b = this.player.body.body as Phaser.Physics.Arcade.Body;
    return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
  }

  private updateHazards(time: number) {
    const playerRect = this.playerRect();

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      const { rect, damage, type } = h;

      if (!rect.active) {
        if (!h.hit) {
          eventBus.emit(GameEvent.HazardContact, { type, dodged: true });
          this.emitNearMiss(type, rect);
        }
        this.hazards.splice(i, 1);
        continue;
      }

      const hzRect = new Phaser.Geom.Rectangle(
        rect.x - rect.width / 2,
        rect.y - rect.height / 2,
        rect.width,
        rect.height
      );
      if (this.consumeHazardIntoCover(hzRect, 16)) {
        h.hit = true;
        this.hazards.splice(i, 1);
        rect.destroy();
        continue;
      }
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerRect, hzRect)) {
        const dodged = this.player.isInvulnerable(time);
        eventBus.emit(GameEvent.HazardContact, { type, dodged });
        if (!dodged) {
          this.damagePlayer(damage, type);
        }
        h.hit = true;
        this.hazards.splice(i, 1);
        rect.destroy();
      }
    }
  }

  private updateBreathZones(time: number) {
    const dt = this.game.loop.delta / 1000;
    const playerRect = this.playerRect();

    for (let i = this.breathZones.length - 1; i >= 0; i--) {
      const z = this.breathZones[i];

      if (time >= z.endsAt && z.active) {
        z.active = false;
        this.tweens.add({
          targets: z.rect,
          alpha: 0,
          duration: FROST_BREATH.fadeOutMs,
          onComplete: () => z.rect.destroy(),
        });
        this.breathZones.splice(i, 1);
        continue;
      }

      const zRect = new Phaser.Geom.Rectangle(
        z.rect.x - z.rect.width / 2,
        z.rect.y - z.rect.height / 2,
        z.rect.width,
        z.rect.height
      );
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerRect, zRect)) {
        if (this.isPlayerInSafeZone(playerRect)) continue;
        this.player.applySlow(FROST_BREATH.slowMultiplier, FROST_BREATH.slowRefreshMs);
        const dps = FROST_BREATH.damagePerSecond * bossParams.monsterAggression;
        if (this.playerShield > 0) {
          this.consumeShield(dps * dt);
        } else {
          this.player.applyDot(dps, dt, "frost_breath");
        }
      }
    }
  }

  private updateShockwaves(time: number) {
    const dt = this.game.loop.delta / 1000;
    const playerRect = this.playerRect();
    const { leftBound, rightBound } = runConfig.arenaConfig;

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      if (!sw.rect.active) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      sw.rect.x += sw.direction * GROUND_SLAM.shockwaveSpeed * bossParams.projectileSpeed * dt;

      if (sw.rect.x < leftBound - 60 || sw.rect.x > rightBound + 60) {
        if (!sw.consumed) {
          eventBus.emit(GameEvent.HazardContact, { type: "ground_slam", dodged: true });
          this.emitNearMiss("ground_slam", sw.rect);
        }
        sw.rect.destroy();
        this.shockwaves.splice(i, 1);
        continue;
      }

      const swRect = new Phaser.Geom.Rectangle(
        sw.rect.x - sw.rect.width / 2,
        sw.rect.y - sw.rect.height / 2,
        sw.rect.width,
        sw.rect.height
      );
      if (!sw.consumed && this.consumeHazardIntoCover(swRect, 26)) {
        sw.consumed = true;
        sw.rect.destroy();
        this.shockwaves.splice(i, 1);
        continue;
      }
      if (!sw.consumed && Phaser.Geom.Intersects.RectangleToRectangle(playerRect, swRect)) {
        const dodged = this.player.isInvulnerable(time);
        eventBus.emit(GameEvent.HazardContact, { type: "ground_slam", dodged });
        if (!dodged) {
          const dmg = Math.round(GROUND_SLAM.damage * bossParams.monsterAggression);
          this.damagePlayer(dmg, "ground_slam");
        }
        sw.consumed = true;
        this.tweens.add({
          targets: sw.rect,
          alpha: 0,
          duration: 160,
          onComplete: () => {
            const idx = this.shockwaves.indexOf(sw);
            if (idx >= 0) this.shockwaves.splice(idx, 1);
            sw.rect.destroy();
          },
        });
      }
    }
  }

  private endRun(win: boolean) {
    if (this.finished) return;
    this.finished = true;
    const survival = Math.round((this.time.now - this.startedAt) / 1000);
    this.time.delayedCall(400, () => {
      if (win) eventBus.emit(GameEvent.Victory, survival);
      else eventBus.emit(GameEvent.GameOver, survival);
    });
  }

  private spawnArenaProps() {
    const arena = runConfig.arenaConfig;

    for (const cover of arena.coverObjects) {
      const rect = this.add
        .rectangle(cover.x, cover.y, cover.width, cover.height, 0x86c8ff, 0.01)
        .setDepth(6);
      const visual = this.createCoverCrystalVisual(cover.x, cover.y, cover.width, cover.height, 0x86c8ff, 0xd8f1ff);
      this.coverObjects.push({ rect, visual, hp: cover.hp, maxHp: cover.hp });
    }

    for (const zone of arena.boostZones) {
      const rect = this.add
        .rectangle(zone.x, ARENA.groundY + 12, zone.width, 18, 0x6bd8ff, 0.08)
        .setDepth(2);
      this.add
        .ellipse(zone.x, ARENA.groundY + 12, zone.width, 24, 0x6bd8ff, 0.16)
        .setStrokeStyle(1, 0xb7f0ff, 0.42)
        .setDepth(2.1)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.boostZones.push({ rect, speedMultiplier: zone.speedMultiplier });
    }
  }

  private updateBoostZones() {
    const playerRect = this.playerRect();
    for (const zone of this.boostZones) {
      const zoneRect = new Phaser.Geom.Rectangle(
        zone.rect.x - zone.rect.width / 2,
        zone.rect.y - zone.rect.height / 2,
        zone.rect.width,
        zone.rect.height
      );
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerRect, zoneRect)) {
        this.player.applySpeedBoost(zone.speedMultiplier, 140);
      }
    }
  }

  private updateDirectorObjects(time: number) {
    const playerRect = this.playerRect();

    for (let i = this.safeZones.length - 1; i >= 0; i--) {
      const zone = this.safeZones[i];
      if (time < zone.endsAt) continue;
      this.tweens.add({
        targets: [zone.visual, ...zone.rings],
        alpha: 0,
        duration: 220,
        onComplete: () => {
          zone.rect.destroy();
          zone.visual.destroy();
          zone.rings.forEach((ring) => ring.destroy());
        },
      });
      this.safeZones.splice(i, 1);
    }

    for (let i = this.shieldPickups.length - 1; i >= 0; i--) {
      const pickup = this.shieldPickups[i];
      const pickupRect = new Phaser.Geom.Rectangle(
        pickup.rect.x - pickup.rect.width / 2,
        pickup.rect.y - pickup.rect.height / 2,
        pickup.rect.width,
        pickup.rect.height
      );
      if (time >= pickup.expiresAt) {
        pickup.rect.destroy();
        pickup.core.destroy();
        this.shieldPickups.splice(i, 1);
        continue;
      }
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerRect, pickupRect)) {
        this.playerShield = Math.min(60, this.playerShield + pickup.amount);
        eventBus.emit(GameEvent.PlayerShieldChange, this.playerShield);
        this.tweens.add({
          targets: [pickup.rect, pickup.core],
          alpha: 0,
          scaleX: 1.6,
          scaleY: 1.6,
          duration: 180,
          onComplete: () => {
            pickup.rect.destroy();
            pickup.core.destroy();
          },
        });
        this.shieldPickups.splice(i, 1);
      }
    }

    if (this.weakPoint && time >= this.weakPoint.endsAt) {
      this.clearWeakPoint();
    }
  }

  private applyDirectorAction(payload: DirectorActionPayload) {
    if (this.finished) return;
    switch (payload.action) {
      case "grant_shield":
        this.spawnShieldPickup(payload.amount ?? 25, payload.durationMs ?? 8000);
        break;
      case "open_safe_zone":
        this.openSafeZone(payload.durationMs ?? 6000);
        break;
      case "trigger_weak_point":
        this.triggerWeakPoint(payload.durationMs ?? 5200, payload.amount ?? 1.8);
        break;
      case "mutate_arena":
        this.mutateArenaCover(payload.durationMs ?? 9000);
        break;
      case "force_attack_chain":
        this.boss.forceAttackChain(payload.intensity ?? 1);
        break;
      case "spawn_support":
        this.spawnSupportBurst(payload.intensity ?? 1);
        break;
    }
  }

  private spawnShieldPickup(amount: number, durationMs: number) {
    const { leftBound, rightBound } = runConfig.arenaConfig;
    const x = Phaser.Math.Clamp(this.player.body.x + Phaser.Math.Between(-160, 160), leftBound + 50, rightBound - 50);
    const rect = this.add
      .ellipse(x, ARENA.groundY - 38, 48, 48, 0x74f5ff, 0.24)
      .setStrokeStyle(2, 0xffffff, 0.95)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);
    const core = this.add
      .ellipse(x, ARENA.groundY - 38, 16, 16, 0xffffff, 0.7)
      .setDepth(8.1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: [rect, core], y: rect.y - 10, yoyo: true, repeat: -1, duration: 700, ease: "Sine.easeInOut" });
    this.shieldPickups.push({ rect, core, amount, expiresAt: this.time.now + durationMs });
  }

  private openSafeZone(durationMs: number) {
    const { leftBound, rightBound } = runConfig.arenaConfig;
    const x = Phaser.Math.Clamp(this.player.body.x, leftBound + 170, rightBound - 170);
    const rect = this.add
      .rectangle(x, ARENA.groundY - 85, 280, 190, 0x74f5ff, 0)
      .setDepth(4);
    const visual = this.add
      .ellipse(x, ARENA.groundY - 85, 300, 168, 0x74f5ff, 0.09)
      .setStrokeStyle(2, 0x74f5ff, 0.7)
      .setDepth(4)
      .setBlendMode(Phaser.BlendModes.ADD);
    const rings = [
      this.add.ellipse(x, ARENA.groundY - 85, 238, 128, 0x74f5ff, 0.03).setStrokeStyle(1, 0xffffff, 0.38).setDepth(4.1).setBlendMode(Phaser.BlendModes.ADD),
      this.add.ellipse(x, ARENA.groundY - 85, 176, 92, 0x74f5ff, 0.02).setStrokeStyle(1, 0xb3ecf8, 0.34).setDepth(4.1).setBlendMode(Phaser.BlendModes.ADD),
    ];
    this.tweens.add({ targets: [visual, ...rings], alpha: { from: 0.08, to: 0.2 }, scaleX: { from: 0.96, to: 1.04 }, yoyo: true, repeat: -1, duration: 520 });
    this.safeZones.push({ rect, visual, rings, endsAt: this.time.now + durationMs });
  }

  private triggerWeakPoint(durationMs: number, damageMultiplier: number) {
    this.clearWeakPoint();
    const circle = this.add
      .ellipse(this.boss.currentX, this.boss.currentY - 24, 72, 72, 0xffb4ab, 0.28)
      .setStrokeStyle(3, 0xffffff, 0.95)
      .setDepth(9);
    this.tweens.add({ targets: circle, scaleX: 1.25, scaleY: 1.25, alpha: { from: 0.22, to: 0.52 }, yoyo: true, repeat: -1, duration: 380 });
    this.weakPoint = { circle, endsAt: this.time.now + durationMs, damageMultiplier };
  }

  private clearWeakPoint() {
    if (!this.weakPoint) return;
    this.weakPoint.circle.destroy();
    this.weakPoint = null;
  }

  private mutateArenaCover(durationMs: number) {
    const { leftBound, rightBound } = runConfig.arenaConfig;
    const existing = this.coverObjects.map((cover) => cover.rect.x);
    const candidates = [leftBound + 210, (leftBound + rightBound) / 2, rightBound - 210];
    const x = candidates.sort((a, b) =>
      Math.min(...existing.map((e) => Math.abs(b - e)), 999) - Math.min(...existing.map((e) => Math.abs(a - e)), 999)
    )[0];
    const rect = this.add
      .rectangle(x, ARENA.groundY - 70, 58, 128, 0xffb4ab, 0.01)
      .setDepth(6);
    const visual = this.createCoverCrystalVisual(x, ARENA.groundY - 70, 58, 128, 0xffb4ab, 0xffdad6);
    const cover = { rect, visual, hp: 42, maxHp: 42 };
    this.coverObjects.push(cover);
    this.time.delayedCall(durationMs, () => {
      const idx = this.coverObjects.indexOf(cover);
      if (idx >= 0) this.coverObjects.splice(idx, 1);
      if (rect.active) rect.destroy();
      if (visual.active) visual.destroy();
    });
  }

  private spawnSupportBurst(intensity: number) {
    const count = Math.max(2, Math.round(2 + intensity));
    const { leftBound, rightBound } = runConfig.arenaConfig;
    for (let i = 0; i < count; i++) {
      this.time.delayedCall(i * 180, () => {
        const x = Phaser.Math.Between(leftBound + 60, rightBound - 60);
        const rect = this.add
          .rectangle(x, -30, 22, 42, runConfig.palette.projectileFill, 0.86)
          .setStrokeStyle(1, runConfig.palette.projectileGlow, 1)
          .setDepth(7);
        this.tweens.add({
          targets: rect,
          y: ARENA.groundY - 30,
          duration: 900 / bossParams.projectileSpeed,
          ease: "Quad.easeIn",
          onComplete: () => rect.destroy(),
        });
        this.registerHazard(rect, 12, "ice_shards");
      });
    }
  }

  private isPlayerInSafeZone(playerRect: Phaser.Geom.Rectangle): boolean {
    return this.safeZones.some((zone) => {
      const rect = new Phaser.Geom.Rectangle(
        zone.rect.x - zone.rect.width / 2,
        zone.rect.y - zone.rect.height / 2,
        zone.rect.width,
        zone.rect.height
      );
      return Phaser.Geom.Intersects.RectangleToRectangle(playerRect, rect);
    });
  }

  private damagePlayer(amount: number, type: AttackType) {
    if (this.isPlayerInSafeZone(this.playerRect())) return;
    const remaining = this.consumeShield(amount);
    if (remaining <= 0) return;
    this.player.takeDamage(remaining);
    eventBus.emit(GameEvent.DamageByType, { type, amount: remaining });
  }

  private consumeShield(amount: number): number {
    if (this.playerShield <= 0) return amount;
    const absorbed = Math.min(this.playerShield, amount);
    this.playerShield = Math.max(0, this.playerShield - absorbed);
    eventBus.emit(GameEvent.PlayerShieldChange, Math.round(this.playerShield));
    return amount - absorbed;
  }

  private emitNearMiss(type: AttackType, rect: Phaser.GameObjects.Rectangle) {
    const playerRect = this.playerRect();
    const px = playerRect.centerX;
    const py = playerRect.centerY;
    const distance = Phaser.Math.Distance.Between(px, py, rect.x, rect.y);
    if (distance <= 95) {
      eventBus.emit(GameEvent.NearMiss, { type, distancePx: Math.round(distance) });
    }
  }

  private consumeHazardIntoCover(hazardRect: Phaser.Geom.Rectangle, damage: number): boolean {
    for (let i = this.coverObjects.length - 1; i >= 0; i--) {
      const cover = this.coverObjects[i];
      const coverRect = new Phaser.Geom.Rectangle(
        cover.rect.x - cover.rect.width / 2,
        cover.rect.y - cover.rect.height / 2,
        cover.rect.width,
        cover.rect.height
      );
      if (!Phaser.Geom.Intersects.RectangleToRectangle(hazardRect, coverRect)) continue;

      cover.hp = Math.max(0, cover.hp - damage);
      const alpha = Phaser.Math.Linear(0.08, 0.24, cover.hp / cover.maxHp);
      cover.rect.setAlpha(alpha * 0.15);
      cover.visual?.setAlpha(Phaser.Math.Linear(0.25, 1, cover.hp / cover.maxHp));

      if (cover.hp <= 0) {
        this.tweens.add({
          targets: [cover.rect, cover.visual].filter(Boolean),
          alpha: 0,
          scaleX: 1.2,
          scaleY: 1.1,
          duration: 180,
          onComplete: () => {
            cover.rect.destroy();
            cover.visual?.destroy();
          },
        });
        this.coverObjects.splice(i, 1);
      }
      return true;
    }
    return false;
  }

  private createCoverCrystalVisual(
    x: number,
    y: number,
    width: number,
    height: number,
    fill: number,
    stroke: number
  ): Phaser.GameObjects.Graphics {
    const g = this.add.graphics().setDepth(6.2);
    const left = x - width / 2;
    const right = x + width / 2;
    const top = y - height / 2;
    const bottom = y + height / 2;
    const midTop = top + height * 0.06;
    const shoulderY = top + height * 0.28;
    const waistY = top + height * 0.7;

    g.fillStyle(fill, 0.19);
    g.lineStyle(2, stroke, 0.78);
    g.beginPath();
    g.moveTo(x, midTop);
    g.lineTo(right, shoulderY);
    g.lineTo(x + width * 0.26, bottom);
    g.lineTo(left, waistY);
    g.lineTo(left + width * 0.18, shoulderY);
    g.closePath();
    g.fillPath();
    g.strokePath();

    g.fillStyle(0xffffff, 0.1);
    g.beginPath();
    g.moveTo(x, midTop + 6);
    g.lineTo(x + width * 0.2, shoulderY + 10);
    g.lineTo(x + width * 0.08, waistY);
    g.lineTo(x - width * 0.06, shoulderY + 18);
    g.closePath();
    g.fillPath();

    g.lineStyle(1, 0xffffff, 0.45);
    g.lineBetween(x, midTop + 8, x + width * 0.08, bottom - 16);
    g.lineBetween(x - width * 0.18, shoulderY + 8, x + width * 0.08, waistY);
    g.lineBetween(x + width * 0.2, shoulderY + 8, x - width * 0.04, bottom - 24);

    return g;
  }

  private drawBackdrop() {
    const W = GAME_WIDTH;
    const H = GAME_HEIGHT;
    const g = this.add.graphics().setDepth(0);

    // ── Sky base ────────────────────────────────────────────────────────────
    g.fillStyle(0x020408, 1);
    g.fillRect(0, 0, W, H);
    // Horizon gradient (layered alpha bands from bottom of sky up)
    g.fillStyle(0x04091e, 1);
    g.fillRect(0, 0, W, H * 0.75);
    g.fillStyle(0x06112e, 0.7);
    g.fillRect(0, 0, W, H * 0.5);
    g.fillStyle(0x081840, 0.5);
    g.fillRect(0, 0, W, H * 0.3);

    // ── Moon + moonlight ────────────────────────────────────────────────────
    const moonX = W * 0.8, moonY = 62;
    g.fillStyle(0x9ccdff, 0.04); g.fillCircle(moonX, moonY, 220);
    g.fillStyle(0xb8d8ff, 0.06); g.fillCircle(moonX, moonY, 140);
    g.fillStyle(0xcee8ff, 0.08); g.fillCircle(moonX, moonY,  80);
    g.fillStyle(0xe8f4ff, 0.75); g.fillCircle(moonX, moonY,  22);
    // Moon crater details
    g.fillStyle(0xcdd8ea, 0.4);
    g.fillCircle(moonX + 8, moonY - 6, 5);
    g.fillCircle(moonX - 6, moonY + 7, 3);

    // ── Stars ───────────────────────────────────────────────────────────────
    const starData = [
      [0.05,0.06,0.9],[0.12,0.14,0.6],[0.18,0.04,1.1],[0.25,0.09,0.7],
      [0.31,0.17,0.5],[0.38,0.05,0.9],[0.43,0.12,0.6],[0.50,0.08,1.0],
      [0.56,0.15,0.5],[0.60,0.03,0.8],[0.67,0.11,0.7],[0.71,0.06,1.2],
      [0.07,0.22,0.6],[0.15,0.28,0.5],[0.22,0.32,0.7],[0.29,0.24,0.6],
      [0.35,0.30,0.9],[0.45,0.26,0.5],[0.52,0.34,0.6],[0.58,0.28,0.8],
      [0.64,0.22,1.0],[0.74,0.30,0.5],[0.85,0.18,0.7],[0.92,0.08,0.6],
      [0.88,0.25,0.5],[0.96,0.14,0.9],[0.03,0.38,0.5],[0.48,0.40,0.6],
      [0.77,0.38,0.7],[0.20,0.42,0.5],[0.62,0.42,0.8],[0.40,0.44,0.5],
    ] as [number, number, number][];
    for (const [fx, fy, r] of starData) {
      g.fillStyle(0xffffff, 0.35 + r * 0.3);
      g.fillCircle(fx * W, fy * H, r * 0.9);
    }

    // ── Distant bay / water reflection ──────────────────────────────────────
    g.fillStyle(0x061838, 0.8);
    g.fillRect(0, H * 0.50, W, 90);
    // Moonlight reflection on water
    g.fillStyle(0x9ccdff, 0.06);
    g.fillRect(W * 0.70, H * 0.50, W * 0.20, 90);
    g.fillStyle(0x9ccdff, 0.04);
    g.fillRect(W * 0.65, H * 0.50, W * 0.30, 90);

    // ── Building silhouettes (far layer — lighter) ───────────────────────
    const farBldgs = [
      [0,80],[70,140],[130,100],[200,170],[280,120],[350,160],[420,90],
      [490,150],[560,110],[620,180],[680,130],[740,100],[810,170],[880,140],
      [950,110],[1010,160],[1070,90],[1130,145],[1190,120],[1240,80],
    ] as [number, number][];
    const groundBase = H - 220;
    for (const [bx, bh] of farBldgs) {
      g.fillStyle(0x060f22, 1);
      g.fillRect(bx, groundBase - bh, 62, bh);
      // Windows (dim, far-away look)
      g.fillStyle(0x1a3568, 0.35);
      for (let wy = groundBase - bh + 8; wy < groundBase - 14; wy += 16) {
        for (let wx = bx + 5; wx < bx + 55; wx += 14) {
          g.fillRect(wx, wy, 7, 8);
        }
      }
      // A few lit windows
      g.fillStyle(0x6ba0d8, 0.55);
      g.fillRect(bx + 5,  groundBase - bh + 8,  7, 8);
      g.fillRect(bx + 33, groundBase - bh + 24, 7, 8);
      g.fillRect(bx + 19, groundBase - bh + 40, 7, 8);
    }

    // ── Building silhouettes (near layer — taller, darker) ───────────────
    const nearBldgs = [
      [0,100],[90,190],[180,130],[265,220],[350,150],[440,200],[520,120],
      [600,210],[680,160],[760,130],[840,220],[920,170],[1000,130],
      [1080,200],[1160,150],[1230,110],
    ] as [number, number][];
    const nearBase = H - 185;
    for (const [bx, bh] of nearBldgs) {
      g.fillStyle(0x040c1c, 1);
      g.fillRect(bx, nearBase - bh, 82, bh);
      // Windows
      g.fillStyle(0x0f2240, 0.5);
      for (let wy = nearBase - bh + 10; wy < nearBase - 10; wy += 18) {
        for (let wx = bx + 6; wx < bx + 74; wx += 16) {
          g.fillRect(wx, wy, 8, 9);
        }
      }
      // Some lit windows with slight warm tint (occupied buildings)
      g.fillStyle(0x4878b0, 0.65);
      g.fillRect(bx + 6,  nearBase - bh + 10, 8, 9);
      g.fillRect(bx + 38, nearBase - bh + 28, 8, 9);
      g.fillStyle(0x8ab4d4, 0.45);
      g.fillRect(bx + 22, nearBase - bh + 46, 8, 9);
    }

    // ── Ground / frozen arena floor ──────────────────────────────────────
    g.fillStyle(0x05101e, 1);
    g.fillRect(0, ARENA.groundY, W, H - ARENA.groundY);
    // Ice surface sheen
    g.fillStyle(0x9ccdff, 0.07);
    g.fillRect(0, ARENA.groundY,     W, 3);
    g.fillStyle(0x9ccdff, 0.04);
    g.fillRect(0, ARENA.groundY + 3, W, H - ARENA.groundY - 3);
    // Frost cracks on ground
    g.lineStyle(1, 0x3a6aaa, 0.25);
    g.lineBetween(200, ARENA.groundY + 10, 380, ARENA.groundY + 30);
    g.lineBetween(380, ARENA.groundY + 30, 500, ARENA.groundY + 15);
    g.lineBetween(600, ARENA.groundY + 8,  780, ARENA.groundY + 35);
    g.lineBetween(780, ARENA.groundY + 35, 900, ARENA.groundY + 18);
    g.lineBetween(950, ARENA.groundY + 12, 1100, ARENA.groundY + 28);
    g.lineStyle(0.5, 0x3a6aaa, 0.15);
    g.lineBetween(310, ARENA.groundY + 20, 360, ARENA.groundY + 40);
    g.lineBetween(690, ARENA.groundY + 22, 740, ARENA.groundY + 8);

    // ── Moonlight column on ground ────────────────────────────────────────
    g.fillStyle(0x9ccdff, 0.04);
    g.fillRect(W * 0.72, ARENA.groundY, W * 0.16, H - ARENA.groundY);

    // ── Fog/mist layer at mid-ground ──────────────────────────────────────
    g.fillStyle(0x0a1e42, 0.3);
    g.fillRect(0, ARENA.groundY - 40, W, 50);
    g.fillStyle(0x0a1e42, 0.15);
    g.fillRect(0, ARENA.groundY - 80, W, 45);
  }

  private drawGeneratedBackdrop() {
    const img = this.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "generated-bg")
      .setDepth(0);
    const scaleX = GAME_WIDTH / img.width;
    const scaleY = GAME_HEIGHT / img.height;
    img.setScale(Math.max(scaleX, scaleY));
    this.backdropImg = img;

    // Darken bottom so the ground reads clearly
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.32);
    g.fillRect(0, ARENA.groundY - 20, GAME_WIDTH, GAME_HEIGHT - ARENA.groundY + 20);
    g.fillStyle(0x9ccdff, 0.12);
    g.fillRect(0, ARENA.groundY, GAME_WIDTH, GAME_HEIGHT - ARENA.groundY);
    g.setDepth(1);
  }

  /**
   * Called when a new background URL is ready (phase transition regen).
   * Loads the image then crossfades from the old backdrop to the new one.
   */
  private crossfadeBackground(url: string) {
    this.bgSwapCounter += 1;
    const textureKey = `phase-bg-${this.bgSwapCounter}`;

    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.textures.exists(textureKey)) return;

      const newImg = this.add
        .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, textureKey)
        .setAlpha(0)
        .setDepth(0);
      const scaleX = GAME_WIDTH / newImg.width;
      const scaleY = GAME_HEIGHT / newImg.height;
      newImg.setScale(Math.max(scaleX, scaleY));

      const oldBackdrop = this.backdropImg;
      this.backdropImg = newImg;

      // Fade in new, fade out old simultaneously
      this.tweens.add({
        targets: newImg,
        alpha: 1,
        duration: 1800,
        ease: "Sine.easeInOut",
      });
      if (oldBackdrop) {
        this.tweens.add({
          targets: oldBackdrop,
          alpha: 0,
          duration: 1800,
          ease: "Sine.easeInOut",
          onComplete: () => oldBackdrop.destroy(),
        });
      }
    });

    this.load.image(textureKey, url);
    this.load.start();
  }

  private applyGeneratedAssets(payload: GeneratedAssetsUpdatePayload) {
    if (payload.backgroundUrl) {
      this.crossfadeBackground(payload.backgroundUrl);
    }
    if (payload.characterUrl) {
      this.swapCharacterSkin(payload.characterUrl);
    }
    if (payload.bossSplashUrl) {
      this.swapBossSkin(payload.bossSplashUrl);
    }
  }

  private swapCharacterSkin(url: string) {
    const textureKey = `live-char-${Date.now()}`;
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.textures.exists(textureKey)) return;
      this.player.setSkin(textureKey);
      if (!this.playerFootGlow) {
        this.playerFootGlow = this.add
          .ellipse(this.player.body.x, this.player.body.y + 26, 70, 20, runConfig.palette.playerBullet, 0.25)
          .setDepth(9);
      }
    });
    this.load.image(textureKey, url);
    this.load.start();
  }

  private swapBossSkin(url: string) {
    const textureKey = `live-boss-${Date.now()}`;
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.textures.exists(textureKey)) return;
      this.boss.setSkin(textureKey);
    });
    this.load.image(textureKey, url);
    this.load.start();
  }

  private makeSnowTexture(): string {
    const key = "snow-flake";
    if (this.textures.exists(key)) return key;
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(2, 2, 2);
    g.generateTexture(key, 4, 4);
    g.destroy();
    return key;
  }

  private spawnSnowfall() {
    const key = this.makeSnowTexture();
    this.add.particles(0, -10, key, {
      x: { min: -20, max: GAME_WIDTH + 20 },
      lifespan: 11000,
      speedY: { min: 35, max: 95 },
      speedX: { min: -25, max: -5 },
      scale: { start: 0.6, end: 0.25 },
      alpha: { start: 0.85, end: 0.15 },
      frequency: 50,
      quantity: 2,
    }).setDepth(1);
  }
}
