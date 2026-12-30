import type { ActiveGamePhase, BossEntity, LockedTarget, WordEntity } from '../types/game';
import { BackgroundFX } from './BackgroundFX';
import { EntityRenderer, POWERUP_STYLES } from './EntityRenderer';
import { VFXManager } from './VFXManager';

export interface RenderFrameState {
  phase: ActiveGamePhase | 'START' | 'PAUSED' | 'GAME_OVER';
  wave: number;
  waveClearReason: 'victory' | 'breach';
  phaseTimer: number;
  words: readonly WordEntity[];
  boss: BossEntity | null;
  lockedTarget: LockedTarget;
  dangerLineY: number;
  freezeRemaining: number;
  freezeDuration: number;
}

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly background = new BackgroundFX();
  readonly entities = new EntityRenderer();
  readonly vfx = new VFXManager();

  private cssWidth = 1024;
  private cssHeight = 640;
  private time = 0;
  private trauma = 0;
  private redFlash = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.resize(canvas.clientWidth || 1024, canvas.clientHeight || 640);
  }

  getSize(): { width: number; height: number } {
    return { width: this.cssWidth, height: this.cssHeight };
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(320, Math.floor(width));
    const safeH = Math.max(260, Math.floor(height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.cssWidth = safeW;
    this.cssHeight = safeH;
    this.canvas.width = Math.floor(safeW * dpr);
    this.canvas.height = Math.floor(safeH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.background.resize(safeW, safeH);
  }

  measureWord(text: string, isPowerUp: boolean, meaning?: string): { width: number; height: number } {
    return this.entities.measureWordCapsule(this.ctx, text, isPowerUp, meaning);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  triggerRedFlash(intensity: number): void {
    this.redFlash = Math.min(1, Math.max(this.redFlash, intensity));
  }

  resetEffects(): void {
    this.trauma = 0;
    this.redFlash = 0;
    this.vfx.reset();
  }

  update(
    dt: number,
    freezeFactor: number,
    isBossFight: boolean,
    turretTarget: { x: number; y: number } | null,
    dangerLineY: number,
  ): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.redFlash = Math.max(0, this.redFlash - dt * 2.4);

    this.background.update(dt, freezeFactor, isBossFight);
    this.vfx.update(dt);

    if (turretTarget) {
      const origin = this.vfx.getTurretOrigin(this.cssWidth, dangerLineY);
      this.vfx.aimToward(origin.x, origin.y, turretTarget.x, turretTarget.y, dt);
    }
  }

  render(state: RenderFrameState): void {
    const ctx = this.ctx;
    const w = this.cssWidth;
    const h = this.cssHeight;
    const freezeIntensity =
      state.freezeRemaining > 0 && state.freezeDuration > 0
        ? Math.min(1, state.freezeRemaining / Math.min(0.8, state.freezeDuration))
        : 0;
    const isBossFight = state.phase === 'BOSS_FIGHT' || state.phase === 'BOSS_WARNING';

    // Trauma-based screen shake
    const shakeAmt = this.trauma * this.trauma * 15;
    const shakeX = shakeAmt > 0.2 ? (Math.random() - 0.5) * 2 * shakeAmt : 0;
    const shakeY = shakeAmt > 0.2 ? (Math.random() - 0.5) * 2 * shakeAmt : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Cyber background, rain & 3D grid
    this.background.draw(ctx, state.dangerLineY, freezeIntensity, isBossFight);

    // 2. Danger Line at bottom of playfield
    const anyNearDanger = this.checkAnyNearDanger(state.words, state.boss, state.dangerLineY);
    this.drawDangerLine(ctx, w, state.dangerLineY, anyNearDanger, isBossFight);

    // 3. Draw VFX sightline beneath entities
    let lockLineTarget: { x: number; y: number; color: string } | null = null;
    let lockedWord: WordEntity | null = null;
    let lockedBoss = false;

    if (state.lockedTarget?.kind === 'word') {
      lockedWord = state.words.find((wd) => wd.id === state.lockedTarget?.id) ?? null;
      if (lockedWord) {
        const col =
          lockedWord.kind === 'powerup' && lockedWord.powerUpType
            ? POWERUP_STYLES[lockedWord.powerUpType].accent
            : '#00f5d4';
        lockLineTarget = { x: lockedWord.x, y: lockedWord.y + lockedWord.height / 2, color: col };
      }
    } else if (state.lockedTarget?.kind === 'boss' && state.boss) {
      lockedBoss = true;
      lockLineTarget = {
        x: state.boss.x,
        y: state.boss.y + state.boss.height / 2,
        color: '#00f5d4',
      };
    }

    // 4. Draw non-locked words first
    for (const word of state.words) {
      if (lockedWord && word.id === lockedWord.id) continue;
      this.entities.drawWordCapsule(ctx, word, false, state.dangerLineY, this.time);
    }

    // 5. Draw Boss (if not locked; locked Boss draws elevated)
    if (state.boss && !lockedBoss) {
      this.entities.drawBoss(ctx, state.boss, false, this.time);
    }

    // 6. Draw locked target ON TOP so it is always unmistakable!
    if (lockedWord) {
      this.entities.drawWordCapsule(ctx, lockedWord, true, state.dangerLineY, this.time);
    } else if (state.boss && lockedBoss) {
      this.entities.drawBoss(ctx, state.boss, true, this.time);
    }

    // 7. Laser turret, beams, particles, EMP rings, floating score text
    this.vfx.draw(ctx, w, state.dangerLineY, lockLineTarget);

    // 8. Center holographic phase banners (Boss Warning / Wave Clear)
    if (state.phase === 'BOSS_WARNING') {
      this.drawBossWarningBanner(ctx, w, h);
    } else if (state.phase === 'WAVE_CLEAR') {
      this.drawWaveClearBanner(ctx, w, h, state.wave, state.waveClearReason);
    }

    ctx.restore();

    // 9. Red danger/damage vignette flash (unshaken overlay)
    if (this.redFlash > 0.01) {
      ctx.save();
      const grad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.28,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72,
      );
      grad.addColorStop(0, 'rgba(255, 42, 109, 0)');
      grad.addColorStop(1, `rgba(255, 42, 109, ${(0.52 * this.redFlash).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(255, 42, 109, ${(0.82 * this.redFlash).toFixed(3)})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.restore();
    }
  }

  private checkAnyNearDanger(
    words: readonly WordEntity[],
    boss: BossEntity | null,
    dangerLineY: number,
  ): boolean {
    const threshold = dangerLineY - Math.max(90, dangerLineY * 0.22);
    for (const w of words) {
      if (w.kind === 'normal' && w.y + w.height / 2 >= threshold) return true;
    }
    if (boss && boss.y + boss.height / 2 >= threshold) return true;
    return false;
  }

  private drawDangerLine(
    ctx: CanvasRenderingContext2D,
    w: number,
    dangerLineY: number,
    alert: boolean,
    isBossFight: boolean,
  ): void {
    const pulse = alert ? 0.65 + Math.sin(this.time * 14) * 0.35 : 0.45 + Math.sin(this.time * 3) * 0.12;
    const baseRgb = alert || isBossFight ? '255, 42, 109' : '255, 92, 138';

    ctx.save();

    // Soft upward danger zone haze
    const haze = ctx.createLinearGradient(0, dangerLineY - 52, 0, dangerLineY);
    haze.addColorStop(0, `rgba(${baseRgb}, 0)`);
    haze.addColorStop(1, `rgba(${baseRgb}, ${(0.24 * pulse).toFixed(3)})`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, dangerLineY - 52, w, 52);

    // Main laser line
    ctx.strokeStyle = `rgba(${baseRgb}, ${Math.min(1, pulse + 0.25).toFixed(3)})`;
    ctx.lineWidth = alert ? 3 : 2;
    ctx.shadowColor = `rgb(${baseRgb})`;
    ctx.shadowBlur = alert ? 18 : 10;
    ctx.beginPath();
    ctx.moveTo(0, dangerLineY);
    ctx.lineTo(w, dangerLineY);
    ctx.stroke();

    // Diagonal hazard ticks along line
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(${baseRgb}, 0.32)`;
    ctx.lineWidth = 1;
    const spacing = 36;
    const offset = (this.time * (alert ? 40 : 14)) % spacing;
    for (let x = -spacing + offset; x < w + spacing; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x, dangerLineY + 1);
      ctx.lineTo(x + 12, dangerLineY + 9);
      ctx.stroke();
    }

    // Subtle danger label
    ctx.font = '700 10px "Orbitron", monospace';
    ctx.fillStyle = `rgba(${baseRgb}, ${alert ? 0.92 : 0.5})`;
    ctx.textAlign = 'left';
    ctx.fillText('DANGER LINE', 14, dangerLineY - 9);
    ctx.textAlign = 'right';
    ctx.fillText(alert ? 'ALERT!' : 'DEFENSE ZONE', w - 14, dangerLineY - 9);

    ctx.restore();
  }

  private drawBossWarningBanner(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const blink = 0.72 + Math.sin(this.time * 18) * 0.28;
    const bannerY = h * 0.36;
    const bannerH = 92;

    ctx.save();
    ctx.fillStyle = 'rgba(22, 3, 12, 0.86)';
    ctx.fillRect(0, bannerY - bannerH / 2, w, bannerH);

    ctx.strokeStyle = `rgba(255, 42, 109, ${blink.toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#ff2a6d';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, bannerY - bannerH / 2);
    ctx.lineTo(w, bannerY - bannerH / 2);
    ctx.moveTo(0, bannerY + bannerH / 2);
    ctx.lineTo(w, bannerY + bannerH / 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff2a6d';
    ctx.font = '900 28px "Orbitron", "Chakra Petch", sans-serif';
    ctx.fillText('WARNING: CYBER BOSS DETECTED', w * 0.5, bannerY - 12);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd6e2';
    ctx.font = '600 15px "Chakra Petch", "Segoe UI", sans-serif';
    ctx.fillText('CẢNH BÁO! CHUẨN BỊ ĐỐI ĐẦU BOSS & TỪ RƠI SONG SONG', w * 0.5, bannerY + 20);
    ctx.restore();
  }

  private drawWaveClearBanner(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    wave: number,
    reason: 'victory' | 'breach',
  ): void {
    const bannerY = h * 0.36;
    const bannerH = 88;
    const isVictory = reason === 'victory';
    const color = isVictory ? '#00ff88' : '#ffb800';

    ctx.save();
    ctx.fillStyle = isVictory ? 'rgba(3, 24, 18, 0.84)' : 'rgba(28, 16, 4, 0.84)';
    ctx.fillRect(0, bannerY - bannerH / 2, w, bannerH);

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, bannerY - bannerH / 2);
    ctx.lineTo(w, bannerY - bannerH / 2);
    ctx.moveTo(0, bannerY + bannerH / 2);
    ctx.lineTo(w, bannerY + bannerH / 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = '900 26px "Orbitron", "Chakra Petch", sans-serif';
    ctx.fillText(isVictory ? `WAVE ${wave} CLEARED!` : `WAVE ${wave} BREACHED`, w * 0.5, bannerY - 12);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#eafaf4';
    ctx.font = '600 15px "Chakra Petch", "Segoe UI", sans-serif';
    ctx.fillText(
      isVictory ? `ĐANG CHUYỂN SANG WAVE ${wave + 1}...` : `HỆ THỐNG HỒI PHỤC — WAVE ${wave + 1} SẮP BẮT ĐẦU`,
      w * 0.5,
      bannerY + 20,
    );
    ctx.restore();
  }
}
