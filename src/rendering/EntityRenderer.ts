import { MISTYPE_SHAKE_SEC } from '../config/balance';
import type { BossEntity, PowerUpType, WordEntity } from '../types/game';

const WORD_FONT = '700 20px "JetBrains Mono", "Cascadia Mono", Consolas, monospace';
const BOSS_WORD_FONT = '700 23px "JetBrains Mono", "Cascadia Mono", Consolas, monospace';
const BADGE_FONT = '700 10px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
const MEANING_FONT = '600 12px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
const BOSS_MEANING_FONT = '600 13px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
const WORD_CHAR_TRACKING = 1.6;
const BOSS_CHAR_TRACKING = 2.0;
const MAX_WORD_MEANING_WIDTH = 220;

export interface PowerUpStyle {
  accent: string;
  bgTint: string;
  icon: string;
  label: string;
}

export const POWERUP_STYLES: Record<PowerUpType, PowerUpStyle> = {
  freeze: {
    accent: '#00e5ff',
    bgTint: 'rgba(0, 38, 56, 0.93)',
    icon: '❄',
    label: 'FREEZE',
  },
  emp: {
    accent: '#ffb800',
    bgTint: 'rgba(48, 30, 6, 0.93)',
    icon: '⚡',
    label: 'EMP',
  },
  heal: {
    accent: '#00ff88',
    bgTint: 'rgba(4, 42, 26, 0.93)',
    icon: '✚',
    label: 'HEAL',
  },
};

export class EntityRenderer {
  private cachedWordCharWidth = 13.6;
  private cachedBossCharWidth = 15.8;
  private metricsReady = false;

  ensureFontMetrics(ctx: CanvasRenderingContext2D): void {
    if (this.metricsReady) return;
    ctx.save();
    ctx.font = WORD_FONT;
    this.cachedWordCharWidth = ctx.measureText('M').width + WORD_CHAR_TRACKING;
    ctx.font = BOSS_WORD_FONT;
    this.cachedBossCharWidth = ctx.measureText('M').width + BOSS_CHAR_TRACKING;
    ctx.restore();
    this.metricsReady = true;
  }

  measureWordCapsule(
    ctx: CanvasRenderingContext2D,
    text: string,
    isPowerUp: boolean,
    meaning?: string,
  ): { width: number; height: number } {
    ctx.save();
    ctx.font = WORD_FONT;
    const glyphW = Math.max(12, ctx.measureText('M').width);
    const charStep = glyphW + WORD_CHAR_TRACKING;
    const textWidth = Math.max(1, text.length) * charStep - WORD_CHAR_TRACKING;

    const cleanMeaning = meaning?.trim() ?? '';
    let meaningW = 0;
    if (cleanMeaning) {
      ctx.font = MEANING_FONT;
      const truncated = this.truncateText(ctx, cleanMeaning, MAX_WORD_MEANING_WIDTH);
      meaningW = ctx.measureText(truncated).width;
    }
    ctx.restore();

    const contentW = Math.max(textWidth, meaningW);
    const padX = isPowerUp ? 22 : 17;
    const minW = isPowerUp ? 112 : 76;
    const height = isPowerUp
      ? cleanMeaning
        ? 68
        : 50
      : cleanMeaning
        ? 56
        : 38;
    return {
      width: Math.max(minW, Math.ceil(contentW + padX * 2)),
      height,
    };
  }

  getWordCharPosition(word: WordEntity, charIndex: number): { x: number; y: number } {
    const step = this.cachedWordCharWidth;
    const totalWidth = Math.max(1, word.text.length) * step - WORD_CHAR_TRACKING;
    const clampedIdx = Math.max(0, Math.min(word.text.length - 1, charIndex));
    const hasMeaning = Boolean(word.meaning && word.meaning.trim());
    const x = word.x - totalWidth / 2 + clampedIdx * step + step * 0.42;
    const y =
      word.kind === 'powerup'
        ? hasMeaning
          ? word.y + 1
          : word.y + 6
        : hasMeaning
          ? word.y - 8
          : word.y;
    return { x, y };
  }

  getBossCharPosition(boss: BossEntity, charIndex: number): { x: number; y: number } {
    const wordText = boss.words[boss.currentWordIndex] ?? '';
    const step = this.cachedBossCharWidth;
    const totalWidth = Math.max(1, wordText.length) * step - BOSS_CHAR_TRACKING;
    const clampedIdx = Math.max(0, Math.min(Math.max(0, wordText.length - 1), charIndex));
    const hasMeaning = Boolean(boss.wordMeanings?.[boss.currentWordIndex]?.trim());
    const plateTop = boss.y - boss.height / 2 + 54;
    const x = boss.x - totalWidth / 2 + clampedIdx * step + step * 0.42;
    const y = plateTop + (hasMeaning ? 21 : 29);
    return { x, y };
  }

  drawWordCapsule(
    ctx: CanvasRenderingContext2D,
    word: WordEntity,
    isLocked: boolean,
    dangerLineY: number,
    time: number,
  ): void {
    this.ensureFontMetrics(ctx);

    const isPowerUp = word.kind === 'powerup' && Boolean(word.powerUpType);
    const mistypeRatio = word.mistypeTimer > 0 ? word.mistypeTimer / MISTYPE_SHAKE_SEC : 0;
    const shakeX = mistypeRatio > 0 ? Math.sin(time * 80) * 5.5 * mistypeRatio : 0;
    const nearDanger =
      word.kind === 'normal' && word.y + word.height / 2 > dangerLineY - 125;

    const cx = word.x + shakeX;
    const cy = word.y;
    const left = cx - word.width / 2;
    const top = cy - word.height / 2;
    const cut = isPowerUp ? 10 : 7;

    let accent = '#2e6ab0';
    let bgFill = 'rgba(6, 11, 26, 0.92)';
    let glowColor = '';

    if (isPowerUp && word.powerUpType) {
      const style = POWERUP_STYLES[word.powerUpType];
      accent = style.accent;
      bgFill = style.bgTint;
      glowColor = style.accent;
    } else if (nearDanger) {
      accent = '#ff2a6d';
      bgFill = 'rgba(34, 6, 18, 0.94)';
      glowColor = 'rgba(255, 42, 109, 0.65)';
    }

    if (isLocked) {
      accent = mistypeRatio > 0 ? '#ff2a6d' : isPowerUp ? accent : '#00f5d4';
      glowColor = mistypeRatio > 0 ? '#ff2a6d' : accent;
    } else if (mistypeRatio > 0) {
      accent = '#ff2a6d';
      glowColor = '#ff2a6d';
    }

    ctx.save();

    // Capsule chamfered silhouette
    this.traceChamferRect(ctx, left, top, word.width, word.height, cut);

    if (glowColor) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = isLocked ? 18 : 10;
    }
    ctx.fillStyle = bgFill;
    ctx.fill();

    // Crisp outer border
    ctx.lineWidth = isLocked ? 2.4 : isPowerUp ? 2 : 1.5;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Turn off shadow before drawing text so letters stay razor sharp!
    ctx.shadowBlur = 0;

    // Power-up top badge bar
    if (isPowerUp && word.powerUpType) {
      const style = POWERUP_STYLES[word.powerUpType];
      ctx.fillStyle = style.accent;
      ctx.font = BADGE_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${style.icon} ${style.label}`, cx, top + 11);

      // Subtle divider hairline under badge
      ctx.strokeStyle = this.withAlpha(style.accent, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left + 10, top + 20);
      ctx.lineTo(left + word.width - 10, top + 20);
      ctx.stroke();
    }

    // Subtle danger pulse fill overlay
    if (nearDanger && !isPowerUp) {
      const pulse = 0.08 + Math.sin(time * 12) * 0.06;
      ctx.fillStyle = `rgba(255, 42, 109, ${pulse.toFixed(3)})`;
      this.traceChamferRect(ctx, left, top, word.width, word.height, cut);
      ctx.fill();
    }

    // Mistype flash tint inside capsule
    if (mistypeRatio > 0) {
      ctx.fillStyle = `rgba(255, 42, 109, ${(0.28 * mistypeRatio).toFixed(3)})`;
      this.traceChamferRect(ctx, left, top, word.width, word.height, cut);
      ctx.fill();
    }

    // Crisp character-by-character text rendering (zero blur!)
    const meaningText = word.meaning?.trim() ?? '';
    const hasMeaning = meaningText.length > 0;
    const textY = isPowerUp
      ? hasMeaning
        ? cy + 1
        : cy + 8
      : hasMeaning
        ? cy - 8
        : cy + 1;
    this.drawTrackedWordText(
      ctx,
      word.text,
      word.typedIndex,
      cx,
      textY,
      WORD_FONT,
      this.cachedWordCharWidth,
      WORD_CHAR_TRACKING,
      isLocked,
      isPowerUp ? accent : '#39ff14',
      isLocked ? '#f7fbff' : '#dceaff',
    );

    if (hasMeaning) {
      const meaningY = isPowerUp ? cy + 21 : cy + 14;
      let meaningColor = '#9ec7eb';
      if (isPowerUp && word.powerUpType) {
        meaningColor =
          word.powerUpType === 'freeze'
            ? '#b2f5ff'
            : word.powerUpType === 'emp'
              ? '#ffe8a3'
              : '#b8ffdc';
      } else if (isLocked) {
        meaningColor = '#a8fff2';
      } else if (nearDanger) {
        meaningColor = '#ffd0de';
      }
      ctx.font = MEANING_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowBlur = 0;
      ctx.fillStyle = meaningColor;
      const truncated = this.truncateText(
        ctx,
        meaningText,
        Math.min(MAX_WORD_MEANING_WIDTH, word.width - 16),
      );
      ctx.fillText(truncated, cx, meaningY);
    }

    // Animated targeting reticle corners when locked
    if (isLocked) {
      this.drawLockReticle(ctx, left - 6, top - 6, word.width + 12, word.height + 12, accent, time);
    }

    ctx.restore();
  }

  drawBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossEntity,
    isLocked: boolean,
    time: number,
  ): void {
    this.ensureFontMetrics(ctx);

    const mistypeRatio = boss.mistypeTimer > 0 ? boss.mistypeTimer / MISTYPE_SHAKE_SEC : 0;
    const shakeX = mistypeRatio > 0 ? Math.sin(time * 85) * 7 * mistypeRatio : 0;
    const hitFlash = boss.hitFlashTimer > 0 ? boss.hitFlashTimer / 0.22 : 0;
    const stunned = boss.stunTimer > 0;

    const cx = boss.x + shakeX;
    const cy = boss.y;
    const w = boss.width;
    const h = boss.height;
    const left = cx - w / 2;
    const top = cy - h / 2;

    const primaryColor = stunned ? '#ffb800' : isLocked ? '#00f5d4' : '#ff2a6d';
    const auraColor = stunned ? '#ffb800' : '#ff2a6d';

    ctx.save();

    // Subtle pulsing energy halo behind Boss chassis
    const pulse = 1 + Math.sin(time * 6) * 0.03;
    const halo = ctx.createRadialGradient(cx, cy, w * 0.1, cx, cy, w * 0.62 * pulse);
    halo.addColorStop(0, this.withAlpha(auraColor, 0.26));
    halo.addColorStop(0.6, 'rgba(188, 19, 254, 0.08)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - w * 0.72, cy - h * 1.15, w * 1.44, h * 2.3);

    // Side wing fins for armored cyber silhouette
    ctx.fillStyle = 'rgba(26, 7, 32, 0.94)';
    ctx.strokeStyle = '#bc13fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left - 18, cy - 12);
    ctx.lineTo(left, cy - 30);
    ctx.lineTo(left, cy + 30);
    ctx.lineTo(left - 18, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(left + w + 18, cy - 12);
    ctx.lineTo(left + w, cy - 30);
    ctx.lineTo(left + w, cy + 30);
    ctx.lineTo(left + w + 18, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main Boss Chassis
    this.traceChamferRect(ctx, left, top, w, h, 16);
    ctx.shadowColor = auraColor;
    ctx.shadowBlur = isLocked ? 28 : 20;
    ctx.fillStyle = hitFlash > 0.2 ? 'rgba(92, 24, 58, 0.96)' : 'rgba(14, 5, 24, 0.95)';
    ctx.fill();

    ctx.lineWidth = isLocked ? 3.2 : 2.5;
    ctx.strokeStyle = primaryColor;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner accent frame
    this.traceChamferRect(ctx, left + 5, top + 5, w - 10, h - 10, 12);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(188, 19, 254, 0.45)';
    ctx.stroke();

    // Header: Boss Name + Word Progress
    ctx.font = '700 12px "Orbitron", "Chakra Petch", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = stunned ? '#ffb800' : '#ff6b9d';
    ctx.fillText(stunned ? `⚡ ${boss.name} [STUN]` : `◆ ${boss.name}`, left + 20, top + 20);

    const wordNum = Math.min(boss.words.length, boss.currentWordIndex + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2d4ff';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(`SEQ ${wordNum}/${boss.words.length}`, left + w - 20, top + 20);

    // Dual-layer HP bar (ghost white damage trail + active gradient fill)
    const barX = left + 20;
    const barY = top + 34;
    const barW = w - 40;
    const barH = 12;
    const hpRatio = boss.maxHp > 0 ? Math.max(0, boss.currentHp / boss.maxHp) : 0;
    const displayRatio = boss.maxHp > 0 ? Math.max(hpRatio, boss.displayHp / boss.maxHp) : 0;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(barX, barY, barW, barH);

    // Ghost trail
    ctx.fillStyle = 'rgba(255, 232, 238, 0.65)';
    ctx.fillRect(barX, barY, barW * displayRatio, barH);

    // Active HP fill
    const hpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    hpGrad.addColorStop(0, '#ff2a6d');
    hpGrad.addColorStop(0.5, '#ff4d94');
    hpGrad.addColorStop(1, '#bc13fe');
    ctx.fillStyle = hpGrad;
    ctx.fillRect(barX, barY, barW * hpRatio, barH);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    // HP % label inside bar
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.ceil(hpRatio * 100)}%`, cx, barY + barH / 2 + 0.5);

    // Current active Boss word plate
    const plateX = left + 18;
    const plateY = top + 54;
    const plateW = w - 36;
    const plateH = 58;
    this.traceChamferRect(ctx, plateX, plateY, plateW, plateH, 8);
    ctx.fillStyle = boss.wordSwitchFlash > 0
      ? 'rgba(0, 245, 212, 0.22)'
      : 'rgba(4, 7, 18, 0.96)';
    ctx.fill();
    ctx.strokeStyle = isLocked ? '#00f5d4' : 'rgba(255, 42, 109, 0.6)';
    ctx.lineWidth = isLocked ? 2 : 1.2;
    ctx.stroke();

    const activeWord = boss.words[boss.currentWordIndex] ?? '';
    const activeMeaning = boss.wordMeanings?.[boss.currentWordIndex]?.trim() ?? '';
    if (activeWord) {
      this.drawTrackedWordText(
        ctx,
        activeWord,
        boss.typedIndex,
        cx,
        activeMeaning ? plateY + 21 : plateY + plateH / 2 + 1,
        BOSS_WORD_FONT,
        this.cachedBossCharWidth,
        BOSS_CHAR_TRACKING,
        isLocked,
        '#39ff14',
        '#ffffff',
      );
      if (activeMeaning) {
        ctx.font = BOSS_MEANING_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowBlur = 0;
        ctx.fillStyle = isLocked ? '#a8fff2' : '#c9e4ff';
        const truncated = this.truncateText(ctx, activeMeaning, plateW - 22);
        ctx.fillText(truncated, cx, plateY + 45);
      }
    }

    // White impact flash overlay on hit
    if (hitFlash > 0) {
      this.traceChamferRect(ctx, left, top, w, h, 16);
      ctx.fillStyle = `rgba(255, 255, 255, ${(hitFlash * 0.35).toFixed(3)})`;
      ctx.fill();
    }

    // Mistype red pulse overlay
    if (mistypeRatio > 0) {
      this.traceChamferRect(ctx, left, top, w, h, 16);
      ctx.fillStyle = `rgba(255, 42, 109, ${(mistypeRatio * 0.3).toFixed(3)})`;
      ctx.fill();
    }

    // Electric lightning crackle when EMP stunned
    if (stunned) {
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const startX = left + 25 + Math.random() * (w - 50);
        const startY = top - 4;
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX + (Math.random() - 0.5) * 28, startY + 26);
        ctx.lineTo(startX + (Math.random() - 0.5) * 34, startY + 58);
        ctx.stroke();
      }
    }

    // Prominent lock reticle brackets
    if (isLocked) {
      this.drawLockReticle(ctx, left - 8, top - 8, w + 16, h + 16, '#00f5d4', time);
    }

    ctx.restore();
  }

  private drawTrackedWordText(
    ctx: CanvasRenderingContext2D,
    text: string,
    typedIndex: number,
    centerX: number,
    centerY: number,
    font: string,
    charStep: number,
    tracking: number,
    isLocked: boolean,
    typedColor: string,
    untypedColor: string,
  ): void {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const totalWidth = Math.max(1, text.length) * charStep - tracking;
    let x = centerX - totalWidth / 2 + (charStep - tracking) / 2;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i].toUpperCase();
      const isTyped = i < typedIndex;
      const isNext = isLocked && i === typedIndex;

      if (isNext) {
        // Highlight bar under the very next expected key
        ctx.fillStyle = 'rgba(0, 245, 212, 0.25)';
        ctx.fillRect(x - charStep * 0.44, centerY - 12, charStep * 0.88, 24);
        ctx.fillStyle = '#00f5d4';
        ctx.fillRect(x - charStep * 0.44, centerY + 11, charStep * 0.88, 2.5);
      }

      ctx.fillStyle = isTyped ? typedColor : isNext ? '#ffffff' : untypedColor;
      ctx.fillText(ch, x, centerY);
      x += charStep;
    }
  }

  private drawLockReticle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    time: number,
  ): void {
    const pulse = Math.sin(time * 10) * 1.6;
    const bx = x - pulse;
    const by = y - pulse;
    const bw = w + pulse * 2;
    const bh = h + pulse * 2;
    const arm = 12;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;

    // Top-left
    ctx.beginPath();
    ctx.moveTo(bx, by + arm);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + arm, by);
    // Top-right
    ctx.moveTo(bx + bw - arm, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw, by + arm);
    // Bottom-right
    ctx.moveTo(bx + bw, by + bh - arm);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(bx + bw - arm, by + bh);
    // Bottom-left
    ctx.moveTo(bx + arm, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx, by + bh - arm);
    ctx.stroke();

    ctx.restore();
  }

  private traceChamferRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    cut: number,
  ): void {
    const c = Math.min(cut, w * 0.25, h * 0.25);
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
    ctx.closePath();
  }

  private truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (maxWidth <= 20 || ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1).trimEnd();
    }
    return `${out}…`;
  }

  private withAlpha(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
  }
}
