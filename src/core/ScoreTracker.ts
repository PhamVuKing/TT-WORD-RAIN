import {
  DIFFICULTY_CONFIGS,
  calcBossBounty,
  calcEmpWordScore,
  calcOverhealBonus,
  calcWordScore,
  getComboMultiplier,
} from '../config/balance';
import type { Difficulty, GameStats } from '../types/game';

export interface HealResult {
  healedHp: number;
  excessHp: number;
  overhealBonus: number;
}

export class ScoreTracker {
  private difficulty: Difficulty;
  private maxHp: number;
  private hp: number;
  private score = 0;
  private highScore: number;
  private initialHighScore: number;
  private isNewHighScore = false;
  private combo = 0;
  private maxCombo = 0;
  private correctChars = 0;
  private mistypeChars = 0;
  private wordsDestroyed = 0;
  private bossesDefeated = 0;
  private activePlaySeconds = 0;

  constructor(difficulty: Difficulty, savedHighScore: number) {
    this.difficulty = difficulty;
    const cfg = DIFFICULTY_CONFIGS[difficulty];
    this.maxHp = cfg.maxHp;
    this.hp = cfg.maxHp;
    this.highScore = Math.max(0, Math.floor(savedHighScore));
    this.initialHighScore = this.highScore;
  }

  reset(difficulty: Difficulty, savedHighScore: number): void {
    this.difficulty = difficulty;
    const cfg = DIFFICULTY_CONFIGS[difficulty];
    this.maxHp = cfg.maxHp;
    this.hp = cfg.maxHp;
    this.score = 0;
    this.highScore = Math.max(0, Math.floor(savedHighScore));
    this.initialHighScore = this.highScore;
    this.isNewHighScore = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.correctChars = 0;
    this.mistypeChars = 0;
    this.wordsDestroyed = 0;
    this.bossesDefeated = 0;
    this.activePlaySeconds = 0;
  }

  addActiveTime(dt: number): void {
    if (dt > 0 && Number.isFinite(dt)) {
      this.activePlaySeconds += dt;
    }
  }

  recordCorrectChar(): void {
    this.correctChars++;
    this.combo++;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
  }

  recordMistype(): void {
    this.mistypeChars++;
    this.combo = 0;
  }

  awardWordComplete(wordLength: number, wave: number, isBossWord = false): number {
    const diffMult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const comboMult = this.getComboMultiplier();
    const points = calcWordScore(wordLength, wave, comboMult, diffMult, isBossWord);
    this.addScore(points);
    this.wordsDestroyed++;
    return points;
  }

  awardEmpWordClear(wordLength: number, wave: number): number {
    const diffMult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const points = calcEmpWordScore(wordLength, wave, diffMult);
    this.addScore(points);
    this.wordsDestroyed++;
    return points;
  }

  awardBossDefeat(wave: number): number {
    const diffMult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const bounty = calcBossBounty(wave, diffMult);
    this.addScore(bounty);
    this.bossesDefeated++;
    return bounty;
  }

  applyHeal(healAmount: number): HealResult {
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    const missing = Math.max(0, this.maxHp - this.hp);
    const healedHp = Math.min(missing, Math.max(0, healAmount));
    const excessHp = Math.max(0, healAmount - healedHp);
    this.hp = Math.min(this.maxHp, this.hp + healedHp);

    const overhealBonus = calcOverhealBonus(excessHp, healAmount, cfg.scoreMultiplier);
    if (overhealBonus > 0) {
      this.addScore(overhealBonus);
    }

    return { healedHp, excessHp, overhealBonus };
  }

  applyDamage(damage: number): boolean {
    const safeDmg = Math.max(0, damage);
    this.hp = Math.max(0, this.hp - safeDmg);
    this.combo = 0;
    return this.hp <= 0;
  }

  addScore(points: number): void {
    if (points <= 0 || !Number.isFinite(points)) return;
    this.score += Math.round(points);
    if (this.score > this.highScore) {
      this.highScore = this.score;
      if (this.score > this.initialHighScore || this.initialHighScore === 0) {
        this.isNewHighScore = true;
      }
    }
  }

  getHp(): number {
    return this.hp;
  }

  getMaxHp(): number {
    return this.maxHp;
  }

  getHpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  getScore(): number {
    return this.score;
  }

  getHighScore(): number {
    return this.highScore;
  }

  getIsNewHighScore(): boolean {
    return this.isNewHighScore;
  }

  getCombo(): number {
    return this.combo;
  }

  getMaxCombo(): number {
    return this.maxCombo;
  }

  getComboMultiplier(): number {
    return getComboMultiplier(this.combo);
  }

  getWpm(): number {
    if (this.correctChars === 0) return 0;
    const effectiveMinutes = Math.max(this.activePlaySeconds, 3) / 60;
    return Math.round(this.correctChars / 5 / effectiveMinutes);
  }

  getAccuracy(): number {
    const total = this.correctChars + this.mistypeChars;
    if (total === 0) return 100;
    return Math.round((this.correctChars / total) * 1000) / 10;
  }

  toStats(
    wave: number,
    waveSpawned: number,
    waveQuota: number,
    freezeRemaining: number,
    freezeDuration: number,
  ): GameStats {
    return {
      difficulty: this.difficulty,
      score: this.score,
      highScore: this.highScore,
      isNewHighScore: this.isNewHighScore,
      hp: this.hp,
      maxHp: this.maxHp,
      wave,
      waveProgress: waveQuota > 0 ? Math.min(1, waveSpawned / waveQuota) : 1,
      waveSpawned,
      waveQuota,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboMultiplier: this.getComboMultiplier(),
      wpm: this.getWpm(),
      accuracy: this.getAccuracy(),
      correctChars: this.correctChars,
      mistypeChars: this.mistypeChars,
      wordsDestroyed: this.wordsDestroyed,
      bossesDefeated: this.bossesDefeated,
      activePlaySeconds: this.activePlaySeconds,
      freezeRemaining,
      freezeDuration,
    };
  }
}
