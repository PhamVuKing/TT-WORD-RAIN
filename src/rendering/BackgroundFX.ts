interface RainStreak {
  x: number;
  y: number;
  length: number;
  speed: number;
  width: number;
  alpha: number;
  color: string;
}

interface IceCrystal {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  alpha: number;
  phase: number;
}

const RAIN_COLORS = ['#00f5d4', '#bc13fe', '#00bbff', '#ff2a6d'];

export class BackgroundFX {
  private width = 1024;
  private height = 640;
  private gridOffset = 0;
  private time = 0;
  private streaks: RainStreak[] = [];
  private crystals: IceCrystal[] = [];

  constructor() {
    this.rebuildParticles(1024, 640);
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    if (Math.abs(width - this.width) > 4 || Math.abs(height - this.height) > 4) {
      this.width = width;
      this.height = height;
      this.rebuildParticles(width, height);
    }
  }

  update(dt: number, freezeFactor: number, isBossFight: boolean): void {
    this.time += dt;
    const speedScale = 0.25 + freezeFactor * 0.75;
    const bossBoost = isBossFight ? 1.35 : 1.0;

    this.gridOffset = (this.gridOffset + dt * 38 * speedScale * bossBoost) % 48;

    for (const s of this.streaks) {
      s.y += s.speed * dt * speedScale * bossBoost;
      if (s.y - s.length > this.height) {
        s.y = -Math.random() * 140;
        s.x = Math.random() * this.width;
      }
    }

    for (const c of this.crystals) {
      c.y += c.speed * dt;
      c.x += Math.sin(this.time * 1.4 + c.phase) * c.drift * dt;
      if (c.y > this.height + 12) {
        c.y = -12;
        c.x = Math.random() * this.width;
      }
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    dangerLineY: number,
    freezeIntensity: number,
    isBossFight: boolean,
  ): void {
    const w = this.width;
    const h = this.height;

    // 1. Deep cyberpunk gradient sky
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isBossFight) {
      bgGrad.addColorStop(0, '#070312');
      bgGrad.addColorStop(0.55, '#0d061f');
      bgGrad.addColorStop(1, '#1a061c');
    } else {
      bgGrad.addColorStop(0, '#03050f');
      bgGrad.addColorStop(0.58, '#070b1e');
      bgGrad.addColorStop(1, '#0d1030');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Subtle horizon neon nebula glow
    const horizonY = Math.min(h * 0.72, dangerLineY - 26);
    const nebula = ctx.createRadialGradient(w * 0.5, horizonY, 20, w * 0.5, horizonY, Math.max(w, h) * 0.55);
    if (freezeIntensity > 0.05) {
      nebula.addColorStop(0, `rgba(0, 229, 255, ${0.18 * freezeIntensity})`);
      nebula.addColorStop(1, 'rgba(0, 229, 255, 0)');
    } else if (isBossFight) {
      nebula.addColorStop(0, 'rgba(255, 42, 109, 0.16)');
      nebula.addColorStop(0.5, 'rgba(188, 19, 254, 0.08)');
      nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      nebula.addColorStop(0, 'rgba(188, 19, 254, 0.13)');
      nebula.addColorStop(0.5, 'rgba(0, 245, 212, 0.06)');
      nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, w, h);

    // 3. Subtle multi-layer neon digital rain (low alpha for razor-sharp word legibility)
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of this.streaks) {
      const grad = ctx.createLinearGradient(s.x, s.y - s.length, s.x, s.y);
      const col = freezeIntensity > 0.25 ? '#7ceeff' : s.color;
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, this.hexToRgba(col, s.alpha));
      ctx.strokeStyle = grad;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.length);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Perspective 3D Cyber Grid in lower portion of arena
    this.drawCyberGrid(ctx, w, h, horizonY, freezeIntensity, isBossFight);

    // 5. Subtle drifting ice crystals & frost rim when Freeze is active
    if (freezeIntensity > 0.01) {
      this.drawFreezeAtmosphere(ctx, w, h, freezeIntensity);
    }
  }

  private drawCyberGrid(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    freezeIntensity: number,
    isBossFight: boolean,
  ): void {
    const gridHeight = h - horizonY;
    if (gridHeight <= 20) return;

    ctx.save();
    const vanishX = w * 0.5;
    const lineColor =
      freezeIntensity > 0.2
        ? '0, 229, 255'
        : isBossFight
          ? '255, 42, 109'
          : '188, 19, 254';
    const horizColor =
      freezeIntensity > 0.2 ? '124, 238, 255' : '0, 245, 212';

    // Clip below horizon
    ctx.beginPath();
    ctx.rect(0, horizonY, w, gridHeight);
    ctx.clip();

    // Perspective vertical fan lines
    const numCols = 18;
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${lineColor}, 0.19)`;
    for (let i = -numCols; i <= numCols; i++) {
      const bottomX = vanishX + (i / numCols) * w * 1.45;
      ctx.beginPath();
      ctx.moveTo(vanishX, horizonY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }

    // Scrolling perspective horizontal lines
    const rows = 11;
    const scrollPhase = this.gridOffset / 48;
    for (let r = 0; r <= rows; r++) {
      const linearT = (r + scrollPhase) / (rows + 1);
      const perspT = Math.pow(linearT, 2.25);
      const y = horizonY + perspT * gridHeight;
      const alpha = 0.05 + perspT * 0.22;
      ctx.strokeStyle = `rgba(${horizColor}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Subtle horizon seam line
    const seamGrad = ctx.createLinearGradient(0, horizonY, w, horizonY);
    seamGrad.addColorStop(0, `rgba(${lineColor}, 0)`);
    seamGrad.addColorStop(0.5, `rgba(${horizColor}, 0.26)`);
    seamGrad.addColorStop(1, `rgba(${lineColor}, 0)`);
    ctx.strokeStyle = seamGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    ctx.restore();
  }

  private drawFreezeAtmosphere(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    intensity: number,
  ): void {
    ctx.save();

    // Soft icy edge vignette
    const vignette = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.3,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    vignette.addColorStop(0, 'rgba(0, 229, 255, 0)');
    vignette.addColorStop(1, `rgba(0, 229, 255, ${(0.24 * intensity).toFixed(3)})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    // Subtle frost border stroke
    ctx.strokeStyle = `rgba(124, 238, 255, ${(0.45 * intensity).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

    // Drifting snow/ice crystals
    ctx.fillStyle = `rgba(210, 250, 255, ${(0.55 * intensity).toFixed(3)})`;
    for (const c of this.crystals) {
      ctx.globalAlpha = c.alpha * intensity;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private rebuildParticles(width: number, height: number): void {
    const count = Math.min(82, Math.max(46, Math.round(width / 18)));
    this.streaks = [];
    for (let i = 0; i < count; i++) {
      const farLayer = i % 3 === 0;
      this.streaks.push({
        x: Math.random() * width,
        y: Math.random() * height,
        length: farLayer ? 42 + Math.random() * 55 : 70 + Math.random() * 90,
        speed: farLayer ? 120 + Math.random() * 95 : 220 + Math.random() * 170,
        width: farLayer ? 1 : 1.5,
        alpha: farLayer ? 0.09 + Math.random() * 0.06 : 0.13 + Math.random() * 0.09,
        color: RAIN_COLORS[Math.floor(Math.random() * RAIN_COLORS.length)],
      });
    }

    this.crystals = [];
    for (let i = 0; i < 42; i++) {
      this.crystals.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 1.2 + Math.random() * 2.2,
        speed: 18 + Math.random() * 28,
        drift: 10 + Math.random() * 18,
        alpha: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
  }
}
