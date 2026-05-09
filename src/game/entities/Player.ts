import Phaser from "phaser";
import { ARENA, PLAYER } from "../constants";
import { eventBus, GameEvent, AttackType } from "../eventBus";
import { runConfig } from "../runConfig";

type SpawnProjectilePayload = {
  x: number;
  y: number;
  angle: number;
  damage: number;
  pierce: number;
  speed: number;
  width: number;
  height: number;
};

export class Player {
  scene: Phaser.Scene;
  body: Phaser.Physics.Arcade.Sprite;
  hp: number = PLAYER.maxHp;
  ultimateCharge = 0;

  private cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd: { left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key };
  private fireKey: Phaser.Input.Keyboard.Key;
  private dodgeKey: Phaser.Input.Keyboard.Key;

  private lastFireAt = 0;
  private dodgingUntil = 0;
  private dodgeReadyAt = 0;
  private invulnUntil = 0;

  private slowMul = 1;
  private slowUntil = 0;
  private speedBoostMul = 1;
  private speedBoostUntil = 0;

  private flashTween?: Phaser.Tweens.Tween;
  private dotAccumulator = 0;

  /**
   * Base scale values — all tween/animation code must multiply against these
   * so setDisplaySize doesn't get accidentally overridden.
   */
  private bsX = 1.0;
  private bsY = 1.0;

  constructor(scene: Phaser.Scene, generatedTexKey?: string) {
    this.scene = scene;

    const tex = generatedTexKey ?? this.makePlayerTexture();
    this.body = scene.physics.add.sprite(scene.scale.width / 2, ARENA.groundY, tex);
    // Physics hitbox stays small and fair
    this.body.setSize(PLAYER.width, PLAYER.height);
    this.body.setCollideWorldBounds(true);
    this.body.setDepth(10);

    if (generatedTexKey) {
      // Read the actual source texture dimensions — NOT this.body.width/height which returns
      // the physics body size (36×64) after setSize(), not the image pixel dimensions.
      const src = scene.textures.get(generatedTexKey).getSourceImage() as HTMLImageElement;
      const srcW = src.naturalWidth  || src.width  || 1024;
      const srcH = src.naturalHeight || src.height || 1024;
      // Desired display: 96 × 144 px — clearly larger than the 36×64 procedural sprite
      this.bsX = 96  / srcW;
      this.bsY = 144 / srcH;
      this.body.setScale(this.bsX, this.bsY);
    }
    // else: procedural texture is exactly PLAYER.width × PLAYER.height, bsX/bsY stay 1.0

    // Idle breathing — uses bsY so it never fights setDisplaySize
    scene.tweens.add({
      targets: this.body,
      scaleY: { from: this.bsY, to: this.bsY * 0.97 },
      yoyo: true,
      repeat: -1,
      duration: 1100,
      ease: "Sine.easeInOut",
    });

    const kb = scene.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = {
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.fireKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.dodgeKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);

    scene.input.on("pointerdown", () => this.tryFire());
  }

  private makePlayerTexture(): string {
    const key = `player-tex-${runConfig.setup.weapon}`;
    if (this.scene.textures.exists(key)) return key;

    const W = PLAYER.width;   // 36
    const H = PLAYER.height;  // 64
    const g = this.scene.make.graphics({ x: 0, y: 0 });
    const weaponTint = runConfig.palette.playerBullet;

    // ── Boots ────────────────────────────────────────────────────────────────
    g.fillStyle(0x091420, 1);
    g.fillRect(4,  H - 10, 12, 10);   // left boot
    g.fillRect(20, H - 10, 12, 10);   // right boot
    g.fillStyle(0x3a92ff, 0.5);
    g.fillRect(4,  H - 11, 12, 2);    // boot top edge
    g.fillRect(20, H - 11, 12, 2);

    // ── Legs ─────────────────────────────────────────────────────────────────
    g.fillStyle(0x0f2240, 1);
    g.fillRect(5,  H - 28, 11, 18);   // left leg
    g.fillRect(20, H - 28, 11, 18);   // right leg
    // knee pad
    g.fillStyle(0x1a4070, 1);
    g.fillRect(5,  H - 33, 11, 7);
    g.fillRect(20, H - 33, 11, 7);

    // ── Belt/waist ───────────────────────────────────────────────────────────
    g.fillStyle(0x061020, 1);
    g.fillRect(4, H - 36, 28, 6);
    g.fillStyle(0x3a92ff, 0.6);
    g.fillRect(15, H - 35, 6, 4);     // buckle

    // ── Torso ────────────────────────────────────────────────────────────────
    g.fillStyle(0x0f2548, 1);
    g.fillRect(5, H - 56, 26, 20);    // torso
    // Chest armor plate
    g.fillStyle(0x1a3f82, 1);
    g.fillRect(9, H - 54, 18, 14);
    // Energy cell / power core
    g.fillStyle(0x9ccdff, 0.9);
    g.fillRect(13, H - 51, 10, 8);
    g.fillStyle(0xffffff, 0.85);
    g.fillRect(15, H - 50, 6, 5);
    // Shoulder pads
    g.fillStyle(0x162e60, 1);
    g.fillRect(2, H - 57, 8, 7);      // left
    g.fillRect(26, H - 57, 8, 7);     // right

    // ── Left arm (non-weapon) ─────────────────────────────────────────────
    g.fillStyle(0x0f2240, 1);
    g.fillRect(1, H - 54, 7, 15);
    g.fillStyle(0x1a3f82, 0.8);
    g.fillRect(1, H - 46, 7, 4);

    // ── Right arm + weapon ────────────────────────────────────────────────
    g.fillStyle(0x0f2240, 1);
    g.fillRect(28, H - 54, 7, 14);
    // Weapon/gun body
    g.fillStyle(0x091420, 1);
    g.fillRect(26, H - 48, 12, 8);    // gun body
    g.fillStyle(weaponTint, 0.7);
    g.fillRect(26, H - 46, 12, 3);    // energy rail on top of gun
    // Barrel (pointing upward, extending beyond torso top)
    g.fillStyle(0x091420, 1);
    g.fillRect(30, H - 58, 5, 12);    // barrel shaft
    // Muzzle glow
    g.fillStyle(weaponTint, 0.9);
    g.fillRect(30, H - 62, 5, 6);
    g.fillStyle(0xffffff, 0.7);
    g.fillRect(31, H - 62, 3, 3);

    // ── Helmet ───────────────────────────────────────────────────────────────
    // Main helmet shape
    g.fillStyle(0x0c1e42, 1);
    g.fillRect(8, H - 64, 20, 10);    // top
    g.fillRect(6, H - 64 + 8, 24, 12); // lower helm (w/ cheek guards)
    // Ridge
    g.fillStyle(0x1a3f82, 1);
    g.fillRect(14, H - 64, 8, 4);
    // Visor
    g.fillStyle(0x020a16, 1);
    g.fillRect(9, H - 56, 18, 8);
    // Visor glow
    g.fillStyle(0x3a92ff, 0.55);
    g.fillRect(9, H - 56, 18, 4);
    g.fillStyle(0x9ccdff, 0.4);
    g.fillRect(10, H - 56, 6, 3);     // lens glare

    g.generateTexture(key, W, H);
    g.destroy();
    return key;
  }

  update(time: number) {
    const left = this.cursors.left?.isDown || this.wasd.left.isDown;
    const right = this.cursors.right?.isDown || this.wasd.right.isDown;

    const slowed = time < this.slowUntil;
    const boosted = time < this.speedBoostUntil;
    const speedMul = (slowed ? this.slowMul : 1) * (boosted ? this.speedBoostMul : 1);

    let speed = 0;
    if (left) speed -= PLAYER.speed * speedMul;
    if (right) speed += PLAYER.speed * speedMul;

    if (time < this.dodgingUntil) {
      const dir = (this.body.body as Phaser.Physics.Arcade.Body).velocity.x >= 0 ? 1 : -1;
      this.body.setVelocityX(dir * PLAYER.dodgeSpeed);
    } else {
      this.body.setVelocityX(speed);
    }

    const { leftBound, rightBound } = runConfig.arenaConfig;
    if (this.body.x < leftBound) this.body.x = leftBound;
    if (this.body.x > rightBound) this.body.x = rightBound;

    // Walk lean: squash scaleX slightly in the direction of movement
    const moving = speed !== 0 && time >= this.dodgingUntil;
    const leanTarget = moving ? this.bsX * (speed > 0 ? 1.08 : 0.93) : this.bsX;
    this.body.scaleX = Phaser.Math.Linear(this.body.scaleX, leanTarget, 0.18);

    this.body.setTint(slowed ? 0x6bb1ff : 0xffffff);

    if (Phaser.Input.Keyboard.JustDown(this.fireKey)) this.tryFire();
    if (Phaser.Input.Keyboard.JustDown(this.dodgeKey)) this.tryDodge(time, speed);
  }

  private tryFire() {
    const now = this.scene.time.now;
    const weapon = runConfig.weaponConfig;
    if (now - this.lastFireAt < weapon.fireCooldownMs) return;
    this.lastFireAt = now;
    eventBus.emit(GameEvent.ShotFired);
    this.addUltimateCharge(weapon.ultimateGainOnFire);

    // Shoot recoil: quick scaleY squash then spring back
    this.body.setScale(this.body.scaleX, this.bsY * 0.82);
    this.scene.tweens.add({
      targets: this.body,
      scaleY: this.bsY,
      duration: 160,
      ease: "Back.easeOut",
    });

    // Muzzle flash particle at weapon tip
    const flash = this.scene.add
      .circle(this.body.x, this.body.y - this.body.displayHeight * 0.48, 6, runConfig.palette.playerBullet, 0.9)
      .setDepth(12);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 2.5,
      duration: 100,
      onComplete: () => flash.destroy(),
    });

    const spawn = (this.scene as Phaser.Scene & { spawnPlayerProjectile?: (payload: SpawnProjectilePayload) => void }).spawnPlayerProjectile;
    if (!spawn) return;

    const muzzleX = this.body.x;
    const muzzleY = this.body.y - PLAYER.height / 2;
    const pelletOffsets = weapon.pelletCount === 1
      ? [0]
      : Array.from({ length: weapon.pelletCount }, (_, i) => {
          const ratio = weapon.pelletCount === 1 ? 0 : i / (weapon.pelletCount - 1);
          return Phaser.Math.Linear(-weapon.spreadRadians, weapon.spreadRadians, ratio);
        });

    for (const angle of pelletOffsets) {
      spawn({
        x: muzzleX,
        y: muzzleY,
        angle,
        damage: weapon.projectileDamage,
        pierce: weapon.pierce,
        speed: weapon.projectileSpeed,
        width: weapon.projectileWidth,
        height: weapon.projectileHeight,
      });
    }
  }

  private tryDodge(time: number, currentSpeed: number) {
    if (time < this.dodgeReadyAt) return;
    eventBus.emit(GameEvent.DodgeAttempt);
    this.dodgingUntil = time + PLAYER.dodgeDurationMs;
    this.dodgeReadyAt = time + PLAYER.dodgeCooldownMs;
    this.invulnUntil  = time + PLAYER.invulnDuringDodgeMs;

    const dir = currentSpeed >= 0 ? 1 : -1;
    this.body.setVelocityX(dir * PLAYER.dodgeSpeed);

    this.flashTween?.stop();
    this.body.setAlpha(0.5);
    this.flashTween = this.scene.tweens.add({
      targets: this.body,
      alpha: { from: 0.5, to: 1 },
      duration: PLAYER.invulnDuringDodgeMs,
      ease: "Sine.easeOut",
    });

    // Ghost trail — 4 afterimages fading blue behind the player
    for (let i = 0; i < 4; i++) {
      this.scene.time.delayedCall(i * 28, () => {
        if (!this.body.active) return;
        const ghost = this.scene.add
          .image(this.body.x, this.body.y, this.body.texture.key)
          .setDisplaySize(this.body.displayWidth, this.body.displayHeight)
          .setAlpha(0.45 - i * 0.08)
          .setTint(0x6bb1ff)
          .setDepth(9);
        this.scene.tweens.add({
          targets: ghost,
          alpha: 0,
          duration: 200,
          onComplete: () => ghost.destroy(),
        });
      });
    }
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  applySlow(multiplier: number, durationMs: number) {
    const now = this.scene.time.now;
    this.slowMul = Math.min(this.slowMul, multiplier);
    this.slowUntil = Math.max(this.slowUntil, now + durationMs);
  }

  applySpeedBoost(multiplier: number, durationMs: number) {
    const now = this.scene.time.now;
    this.speedBoostMul = Math.max(this.speedBoostMul, multiplier);
    this.speedBoostUntil = Math.max(this.speedBoostUntil, now + durationMs);
  }

  applyDot(damagePerSecond: number, deltaSeconds: number, type: AttackType) {
    if (this.hp <= 0) return;
    const now = this.scene.time.now;
    if (this.isInvulnerable(now)) return;
    this.dotAccumulator += damagePerSecond * deltaSeconds;
    if (this.dotAccumulator >= 1) {
      const dmg = Math.floor(this.dotAccumulator);
      this.dotAccumulator -= dmg;
      this.hp = Math.max(0, this.hp - dmg);
      eventBus.emit(GameEvent.PlayerHpChange, this.hp);
      eventBus.emit(GameEvent.DamageByType, { type, amount: dmg });
      if (this.hp <= 0) eventBus.emit(GameEvent.PlayerDefeated);
    }
  }

  takeDamage(amount: number) {
    const now = this.scene.time.now;
    if (this.isInvulnerable(now) || this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - amount);
    eventBus.emit(GameEvent.PlayerHit, amount);
    eventBus.emit(GameEvent.PlayerHpChange, this.hp);

    this.scene.cameras.main.flash(120, 80, 10, 30);
    this.scene.cameras.main.shake(120, 0.004);

    if (this.hp <= 0) {
      eventBus.emit(GameEvent.PlayerDefeated);
    }
  }

  addUltimateCharge(amount: number) {
    const meterMax = runConfig.weaponConfig.meterMax;
    this.ultimateCharge = Math.min(meterMax, this.ultimateCharge + amount);
    eventBus.emit(GameEvent.UltimateChargeChange, {
      current: this.ultimateCharge,
      max: meterMax,
      weapon: runConfig.setup.weapon,
    });
  }

  setSkin(textureKey: string) {
    this.body.setTexture(textureKey);
    const desiredW = 72;
    const desiredH = 108;
    this.bsX = desiredW / (this.body.width || 1024);
    this.bsY = desiredH / (this.body.height || 1024);
    this.body.setScale(this.bsX, this.bsY);
  }
}
