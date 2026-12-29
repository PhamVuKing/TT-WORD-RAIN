interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
  gravity: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface LightningBolt {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export class VFXManager {
  private lasers: LaserBeam[] = [];
  private particles: Particle[] = [];
  private rings: ShockwaveRing[] = [];
  private bolts: LightningBolt[] = [];
  private popups: FloatingText[] = [];
  private turretAngle = -Math.PI / 2;
  private muzzleFlash = 0;

  reset(): void {
    this.lasers = [];
    this.particles = [];
    this.rings = [];
    this.bolts = [];
    this.popups = [];
    this.turretAngle = -Math.PI / 2;
    this.muzzleFlash = 0;
  }

  getTurretOrigin(arenaWidth: number, dangerLineY: number): { x: number; y: number } {
    return {
      x: arenaWidth * 0.5,
      y: dangerLineY + 18,
    };
  }

  spawnLaser(
    turretX: number,
    turretY: number,
    targetX: number,
    targetY: number,
    color: string,
  ): void {
    this.turretAngle = Math.atan2(targetY - turretY, targetX - turretX);
    this.muzzleFlash = 1;

    const nozzleX = turretX + Math.cos(this.turretAngle) * 18;
    const nozzleY = turretY + Math.sin(this.turretAngle) * 18;

    this.lasers.push({
      x1: nozzleX,
      y1: nozzleY,
      x2: targetX,
      y2: targetY,
      color,
      life: 0.135,
      maxLife: 0.135,
    });

    // Crisp impact sparks right where the laser hits the letter
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 75 + Math.random() * 190;
      this.particles.push({
        x: targetX,
        y: targetY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        size: 1.8 + Math.random() * 2.2,
        color: i % 2 === 0 ? '#ffffff' : color,
        life: 0.18 + Math.random() * 0.16,
        maxLife: 0.34,
        drag: 0.92,
        gravity: 160,
      });
    }
  }

  spawnWordExplosion(x: number, y: number, color: string, count = 24): void {
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius: 72,
      color,
      lineWidth: 2.5,
      life: 0.32,
      maxLife: 0.32,
    });

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = 85 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        size: 2 + Math.random() * 3.2,
        color: i % 4 === 0 ? '#ffffff' : color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        drag: 0.94,
        gravity: 210,
      });
    }
  }

  spawnBossExplosion(x: number, y: number): void {
    const colors = ['#ff2a6d', '#bc13fe', '#00f5d4', '#ffb800', '#ffffff'];
    for (let r = 0; r < 3; r++) {
      this.rings.push({
        x,
        y,
        radius: 18 + r * 20,
        maxRadius: 210 + r * 85,
        color: colors[r],
        lineWidth: 4 - r * 0.8,
        life: 0.65 + r * 0.14,
        maxLife: 0.65 + r * 0.14,
      });
    }

    for (let i = 0; i < 68; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 440;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        size: 2.5 + Math.random() * 4.5,
        color: colors[i % colors.length],
        life: 0.55 + Math.random() * 0.55,
        maxLife: 1.1,
        drag: 0.95,
        gravity: 190,
      });
    }
  }

  spawnEmpShockwave(
    originX: number,
    originY: number,
    targets: ReadonlyArray<{ x: number; y: number }>,
    arenaDiag: number,
  ): void {
    this.rings.push({
      x: originX,
      y: originY,
      radius: 14,
      maxRadius: arenaDiag * 0.92,
      color: '#ffb800',
      lineWidth: 6,
      life: 0.58,
      maxLife: 0.58,
    });
    this.rings.push({
      x: originX,
      y: originY,
      radius: 8,
      maxRadius: arenaDiag * 0.68,
      color: '#00f5d4',
      lineWidth: 3.5,
      life: 0.45,
      maxLife: 0.45,
    });

    for (const t of targets) {
      this.bolts.push({
        x1: originX,
        y1: originY,
        x2: t.x,
        y2: t.y,
        color: '#ffe066',
        life: 0.28,
        maxLife: 0.28,
      });
    }
  }

  spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    size = 16,
    duration = 0.95,
  ): void {
    this.popups.push({
      x,
      y,
      vy: -56,
      text,
      color,
      size,
      life: duration,
      maxLife: duration,
    });
  }

  aimToward(turretX: number, turretY: number, targetX: number, targetY: number, dt: number): void {
    const desired = Math.atan2(targetY - turretY, targetX - turretX);
    let diff = desired - this.turretAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.turretAngle += diff * Math.min(1, dt * 16);
  }

  update(dt: number): void {
    if (this.muzzleFlash > 0) {
      this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 10);
    }

    this.lasers = this.lasers.filter((l) => {
      l.life -= dt;
      return l.life > 0;
    });

    this.bolts = this.bolts.filter((b) => {
      b.life -= dt;
      return b.life > 0;
    });

    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      const t = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      r.radius = r.maxRadius * eased;
      return r.life > 0;
    });

    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });

    this.popups = this.popups.filter((t) => {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.95, dt * 60);
      return t.life > 0;
    });
  }

  draw(
    ctx: CanvasRenderingContext2D,
    arenaWidth: number,
    dangerLineY: number,
    lockLineTarget: { x: number; y: number; color: string } | null,
  ): void {
    const turret = this.getTurretOrigin(arenaWidth, dangerLineY);

    ctx.save();

    // 1. Subtle tactical targeting sightline from turret to locked target
    if (lockLineTarget) {
      ctx.save();
      ctx.strokeStyle = lockLineTarget.color;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(turret.x, turret.y);
      ctx.lineTo(lockLineTarget.x, lockLineTarget.y);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Shockwave rings
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * alpha + 0.5;
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. EMP lightning bolts
    for (const b of this.bolts) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#ffb800';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      const segments = 5;
      for (let i = 1; i < segments; i++) {
        const frac = i / segments;
        const px = b.x1 + (b.x2 - b.x1) * frac + (Math.random() - 0.5) * 26;
        const py = b.y1 + (b.y2 - b.y1) * frac + (Math.random() - 0.5) * 26;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Dual-stroke glowing Laser beams
    for (const l of this.lasers) {
      const alpha = Math.max(0, l.life / l.maxLife);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = 6 * alpha + 1.5;
      ctx.shadowColor = l.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();

      // White inner energy core
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.1 * alpha + 0.5;
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Explosion particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 6. Floating score / Power-up popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.popups) {
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${t.size}px "Orbitron", "Chakra Petch", sans-serif`;
      ctx.fillStyle = 'rgba(4, 6, 16, 0.85)';
      ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 8;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    // 7. Bottom Laser Turret
    this.drawTurret(ctx, turret.x, turret.y);

    ctx.restore();
  }

  private drawTurret(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);

    // Base glow ring
    ctx.beginPath();
    ctx.arc(0, 2, 18, Math.PI, 0);
    ctx.fillStyle = 'rgba(10, 22, 48, 0.94)';
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.stroke();

    // Rotating barrel
    ctx.rotate(this.turretAngle);
    ctx.fillStyle = '#0b1836';
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 1.6;
    ctx.fillRect(0, -4, 22, 8);
    ctx.strokeRect(0, -4, 22, 8);

    // Barrel muzzle flash
    if (this.muzzleFlash > 0.05) {
      ctx.fillStyle = `rgba(0, 245, 212, ${this.muzzleFlash.toFixed(3)})`;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(24, 0, 5 + this.muzzleFlash * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
