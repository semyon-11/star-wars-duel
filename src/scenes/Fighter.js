import Phaser from 'phaser';

export default class Fighter {
  constructor(scene, x, floorY, options) {
    this.scene = scene;
    this.x = x;
    this.y = floorY;
    this.targetX = x;
    this.targetY = floorY;
    this.facing = options.facing;
    this.color = options.color;
    this.name = options.name;
    this.health = 100;
    this.attackTimer = 0;
    this.attackDuration = 0.28;
    this.hitFlash = 0;
    this.width = 34;
    this.height = 66;
    this.hasReceivedState = false;

    this.container = scene.add.container(x, floorY);
    this.sprite = null;
    this.currentAnimation = null;
    this.isMoving = false;
    this.isAirborne = false;
    this.lastSpriteHit = false;

    if (options.character === 'player1') {
      this.sprite = scene.add.sprite(0, 0, 'player1-idle')
        .setOrigin(0.5, 1)
        .setScale(1.8);
      this.container.add(this.sprite);
    } else {
      this.bodyGraphics = scene.add.graphics();
      this.saberGraphics = scene.add.graphics();
      this.container.add([this.bodyGraphics, this.saberGraphics]);
      this.drawBody();
      this.drawSaber();
    }
  }

  receiveState(state) {
    if (!state) return;
    const previousTargetX = this.targetX;
    this.targetX = state.x;
    this.targetY = state.y;
    if (state.facing === -1 || state.facing === 1) {
      this.facing = state.facing;
    }
    this.health = state.health;
    this.attackTimer = state.attackTimer;
    this.hitFlash = state.hitFlash;
    if (!this.hasReceivedState) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.hasReceivedState = true;
    }

    const horizontalVelocity = Number.isFinite(state.vx)
      ? state.vx
      : this.targetX - previousTargetX;
    this.isMoving = Math.abs(horizontalVelocity) > 18;

    if (typeof state.onGround === 'boolean') {
      this.isAirborne = !state.onGround;
    } else if (typeof state.grounded === 'boolean') {
      this.isAirborne = !state.grounded;
    } else {
      const groundLevels = [655, 565, 505, 458];
      this.isAirborne = !groundLevels.some((level) => Math.abs(this.targetY - level) < 0.75);
    }
  }

  render(delta) {
    const dt = Math.min(delta / 1000, 0.05);
    const smoothing = 1 - Math.exp(-22 * dt);
    this.x = Phaser.Math.Linear(this.x, this.targetX, smoothing);
    this.y = Phaser.Math.Linear(this.y, this.targetY, smoothing);
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.container.setPosition(this.x, this.y);

    if (this.sprite) {
      const nextAnimation = this.attackTimer > 0
        ? 'attack'
        : this.isAirborne
          ? 'jump'
          : this.isMoving
            ? 'walk'
            : 'idle';

      if (nextAnimation !== this.currentAnimation) {
        this.currentAnimation = nextAnimation;
        if (nextAnimation === 'idle') {
          this.sprite.anims.stop();
          this.sprite.setTexture('player1-idle');
        } else {
          this.sprite.play(`player1-${nextAnimation}`);
        }
      }

      this.sprite.setFlipX(this.facing < 0);
      const isHit = this.hitFlash > 0;
      if (isHit !== this.lastSpriteHit) {
        if (isHit) this.sprite.setTint(0xffc7c7);
        else this.sprite.clearTint();
        this.lastSpriteHit = isHit;
      }
      return;
    }

    // The body only changes when facing or hit-flash state changes.
    const bodyHit = this.hitFlash > 0;
    if (this.lastBodyFacing !== this.facing || this.lastBodyHit !== bodyHit) {
      this.drawBody();
      this.lastBodyFacing = this.facing;
      this.lastBodyHit = bodyHit;
    }

    // The saber needs per-frame drawing only while an attack is animating.
    const saberActive = this.attackTimer > 0;
    if (saberActive || this.lastSaberFacing !== this.facing || this.saberWasActive) {
      this.drawSaber();
      this.lastSaberFacing = this.facing;
      this.saberWasActive = saberActive;
    }
  }

  drawBody() {
    const g = this.bodyGraphics;
    g.clear();

    g.fillStyle(0x080e19, 0.55);
    g.fillEllipse(0, -2, 54, 12);

    g.fillStyle(0x151f30, 1);
    g.fillTriangle(-17, -48, 17, -48, 22, -7);
    g.fillTriangle(-17, -48, -22, -7, 22, -7);

    g.fillStyle(this.hitFlash > 0 ? 0xffd5d5 : 0xd8e0e9, 1);
    g.fillRoundedRect(-12, -55, 24, 35, 5);
    g.fillStyle(0x26374c, 1);
    g.fillRect(-10, -48, 20, 7);

    g.fillStyle(0xc9a98b, 1);
    g.fillCircle(0, -65, 11);
    g.fillStyle(0x17202b, 1);
    g.fillRoundedRect(-12, -77, 24, 8, 4);

    g.fillStyle(0x202c3c, 1);
    g.fillRoundedRect(-15, -23, 12, 21, 4);
    g.fillRoundedRect(3, -23, 12, 21, 4);
    g.fillStyle(0x8493a7, 1);
    g.fillRoundedRect(-16, -5, 14, 5, 2);
    g.fillRoundedRect(2, -5, 14, 5, 2);

    g.fillStyle(0xb7c5d5, 1);
    g.fillRoundedRect(this.facing * 8 - 3, -49, 8, 20, 3);
    g.fillStyle(this.color, 1);
    g.fillRect(-13, -38, 26, 3);
  }

  drawSaber() {
    const g = this.saberGraphics;
    g.clear();

    const active = this.attackTimer > 0;
    const progress = active ? 1 - this.attackTimer / this.attackDuration : 0;
    const startX = this.facing * 12;
    const startY = -39;
    let endX = this.facing * 48;
    let endY = -56;

    if (active) {
      endX = this.facing * (72 + Math.sin(progress * Math.PI) * 8);
      endY = -39 + Math.sin(progress * Math.PI * 2) * 23;
    }

    g.lineStyle(15, this.color, 0.16);
    g.beginPath();
    g.moveTo(startX, startY);
    g.lineTo(endX, endY);
    g.strokePath();

    g.lineStyle(7, this.color, 0.5);
    g.beginPath();
    g.moveTo(startX, startY);
    g.lineTo(endX, endY);
    g.strokePath();

    g.lineStyle(3, 0xffffff, 0.98);
    g.beginPath();
    g.moveTo(startX, startY);
    g.lineTo(endX, endY);
    g.strokePath();

    g.fillStyle(0xdce9ff, 1);
    g.fillCircle(startX, startY, 4);
  }
}
