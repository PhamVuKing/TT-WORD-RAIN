import {
  ARENA_SIDE_MARGIN_PX,
  BOSS_PARALLEL_SPAWN_RATE,
  BOSS_WARNING_SEC,
  BOSS_WORD_RECOIL_PX,
  DANGER_LINE_OFFSET_PX,
  EMP_BOSS_KNOCKBACK_PX,
  EMP_BOSS_STUN_SEC,
  FREEZE_SPAWN_FACTOR,
  POWERUP_BASE_CHANCE,
  POWERUP_MIN_GAP,
  POWERUP_PITY_GAP,
  SPAWN_TOP_Y_PX,
  WAVE_BREACH_CLEAR_SEC,
  WAVE_CLEAR_SEC,
  getBossFallTimeSec,
  getBossWordCount,
  getFallTimeSec,
  getMaxActiveWords,
  getSpawnIntervalSec,
  getTierWeights,
  getWaveQuota,
} from '../config/balance';
import { BOSS_NAMES } from '../config/defaultWords';
import { WordlistService } from '../services/WordlistService';
import type {
  ActiveGamePhase,
  BossEntity,
  Difficulty,
  PowerUpType,
  WordEntity,
  WordTier,
} from '../types/game';

export interface WordMeasurement {
  width: number;
  height: number;
}

export type MeasureWordFn = (
  text: string,
  isPowerUp: boolean,
  meaning?: string,
) => WordMeasurement;

export interface WaveUpdateEvents {
  nextPhase?: ActiveGamePhase;
  bossWarningStarted?: boolean;
  bossSpawned?: BossEntity;
  breachedWords: WordEntity[];
  expiredPowerUps: WordEntity[];
  bossBreached?: BossEntity;
  waveStarted?: number;
  waveClearReason?: 'victory' | 'breach';
}

const DEFAULT_MEASURE: MeasureWordFn = (
  text: string,
  isPowerUp: boolean,
  meaning?: string,
) => {
  const hasMeaning = Boolean(meaning && meaning.trim());
  const wordW = text.length * 14 + (isPowerUp ? 42 : 30);
  const meaningW = hasMeaning ? Math.min(220, meaning!.trim().length * 7.2) + 28 : 0;
  return {
    width: Math.max(88, Math.max(wordW, meaningW)),
    height: isPowerUp ? (hasMeaning ? 68 : 50) : hasMeaning ? 56 : 38,
  };
};

export class WaveManager {
  wave = 1;
  waveSpawnedNormal = 0;
  waveQuota = getWaveQuota(1);
  activeWords: WordEntity[] = [];
  activeBoss: BossEntity | null = null;
  phaseTimer = 0;
  waveClearReason: 'victory' | 'breach' = 'victory';

  private difficulty: Difficulty = 'normal';
  private arenaWidth = 1024;
  private arenaHeight = 640;
  private nextEntityId = 1;
  private spawnTimer = 0.6;
  private wordsSincePowerUp = 0;
  private wavePowerUpsSpawned = 0;
  private elapsedClock = 0;
  private readonly wordlistService: WordlistService;
  private readonly measureWord: MeasureWordFn;
  private readonly rng: () => number;

  constructor(
    wordlistService: WordlistService,
    measureWord: MeasureWordFn = DEFAULT_MEASURE,
    rng: () => number = Math.random,
  ) {
    this.wordlistService = wordlistService;
    this.measureWord = measureWord;
    this.rng = rng;
  }

  getDangerLineY(): number {
    return Math.max(180, this.arenaHeight - DANGER_LINE_OFFSET_PX);
  }

  getFallHeight(): number {
    return Math.max(140, this.getDangerLineY() - SPAWN_TOP_Y_PX);
  }

  setArenaSize(width: number, height: number): void {
    this.arenaWidth = Math.max(320, width);
    this.arenaHeight = Math.max(260, height);
    this.reclampEntities();
  }

  reset(difficulty: Difficulty, arenaWidth: number, arenaHeight: number): void {
    this.difficulty = difficulty;
    this.arenaWidth = Math.max(320, arenaWidth);
    this.arenaHeight = Math.max(260, arenaHeight);
    this.nextEntityId = 1;
    this.activeWords = [];
    this.activeBoss = null;
    this.phaseTimer = 0;
    this.elapsedClock = 0;
    this.waveClearReason = 'victory';
    this.wordlistService.resetSessionHistory();
    this.startWave(1);
  }

  startWave(waveNumber: number): void {
    this.wave = Math.max(1, waveNumber);
    this.waveQuota = getWaveQuota(this.wave);
    this.waveSpawnedNormal = 0;
    this.wordsSincePowerUp = 0;
    this.wavePowerUpsSpawned = 0;
    this.spawnTimer = 0.35;
    this.activeBoss = null;
    this.phaseTimer = 0;
  }

  update(
    dt: number,
    phase: ActiveGamePhase,
    freezeFactor: number,
    isFrozen: boolean,
    hpRatio: number,
  ): WaveUpdateEvents {
    this.elapsedClock += dt;
    const events: WaveUpdateEvents = {
      breachedWords: [],
      expiredPowerUps: [],
    };

    const dangerY = this.getDangerLineY();
    const fallHeight = this.getFallHeight();

    // 1. Move & update existing falling words
    const survivors: WordEntity[] = [];
    for (const word of this.activeWords) {
      if (word.mistypeTimer > 0) {
        word.mistypeTimer = Math.max(0, word.mistypeTimer - dt);
      }

      const speedPx = word.baseSpeedNorm * word.speedVariance * fallHeight * freezeFactor;
      word.y += speedPx * dt;

      if (word.y + word.height / 2 >= dangerY) {
        if (word.kind === 'normal') {
          events.breachedWords.push(word);
        } else {
          // Power-ups expire harmlessly at the Danger Line!
          events.expiredPowerUps.push(word);
        }
      } else {
        survivors.push(word);
      }
    }
    this.activeWords = survivors;

    // 2. Phase-specific spawning & transitions
    if (phase === 'PLAYING') {
      const normalCount = this.countNormalWords();
      const maxActive = getMaxActiveWords(this.difficulty, this.wave);

      if (this.waveSpawnedNormal < this.waveQuota) {
        const spawnScale = isFrozen ? FREEZE_SPAWN_FACTOR : 1;
        this.spawnTimer -= dt * spawnScale;

        // Spawn quickly if arena is empty to keep rhythm exciting
        if (normalCount === 0 && this.spawnTimer > 0.25) {
          this.spawnTimer = 0.25;
        }

        if (this.spawnTimer <= 0 && this.activeWords.length < maxActive) {
          const shouldPowerUp = this.shouldSpawnPowerUp(false);
          if (shouldPowerUp) {
            this.spawnWord(true, hpRatio, false);
          } else {
            this.spawnWord(false, hpRatio, false);
            this.waveSpawnedNormal++;
          }
          const baseInterval = getSpawnIntervalSec(this.difficulty, this.wave);
          this.spawnTimer = baseInterval * (0.86 + this.rng() * 0.28);
        }
      } else if (normalCount <= 1) {
        // Trigger Boss warning smoothly once the wave's normal words are mostly cleared
        this.phaseTimer = BOSS_WARNING_SEC;
        events.nextPhase = 'BOSS_WARNING';
        events.bossWarningStarted = true;
      }
    } else if (phase === 'BOSS_WARNING') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        const boss = this.spawnBoss();
        this.activeBoss = boss;
        this.spawnTimer = 1.25;
        events.bossSpawned = boss;
        events.nextPhase = 'BOSS_FIGHT';
      }
    } else if (phase === 'BOSS_FIGHT') {
      const boss = this.activeBoss;
      if (boss) {
        if (boss.mistypeTimer > 0) boss.mistypeTimer = Math.max(0, boss.mistypeTimer - dt);
        if (boss.hitFlashTimer > 0) boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
        if (boss.wordSwitchFlash > 0) boss.wordSwitchFlash = Math.max(0, boss.wordSwitchFlash - dt);
        if (boss.recoilOffsetY > 0) {
          boss.recoilOffsetY = Math.max(0, boss.recoilOffsetY - 88 * dt);
        }
        // Smooth ghost HP decay
        if (boss.displayHp > boss.currentHp) {
          boss.displayHp = Math.max(
            boss.currentHp,
            boss.displayHp - boss.maxHp * 0.55 * dt,
          );
        } else {
          boss.displayHp = boss.currentHp;
        }

        if (boss.stunTimer > 0) {
          boss.stunTimer = Math.max(0, boss.stunTimer - dt);
        } else {
          const bossFallPx = boss.baseSpeedNorm * fallHeight * freezeFactor;
          boss.y += bossFallPx * dt;
        }

        if (boss.y + boss.height / 2 >= dangerY) {
          events.bossBreached = boss;
          this.activeBoss = null;
          this.phaseTimer = WAVE_BREACH_CLEAR_SEC;
          this.waveClearReason = 'breach';
          events.waveClearReason = 'breach';
          events.nextPhase = 'WAVE_CLEAR';
          return events;
        }
      }

      // Parallel pressure: normal words & occasional rescue power-ups keep falling!
      const maxParallel = Math.max(3, Math.floor(getMaxActiveWords(this.difficulty, this.wave) * 0.72));
      const spawnScale = isFrozen ? FREEZE_SPAWN_FACTOR : 1;
      this.spawnTimer -= dt * spawnScale;
      if (this.spawnTimer <= 0 && this.activeWords.length < maxParallel) {
        const shouldPowerUp = this.shouldSpawnPowerUp(true);
        this.spawnWord(shouldPowerUp, hpRatio, true);
        const parallelInterval =
          getSpawnIntervalSec(this.difficulty, this.wave) / BOSS_PARALLEL_SPAWN_RATE;
        this.spawnTimer = parallelInterval * (0.88 + this.rng() * 0.25);
      }
    } else if (phase === 'WAVE_CLEAR') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.startWave(this.wave + 1);
        events.waveStarted = this.wave;
        events.nextPhase = 'PLAYING';
      }
    }

    return events;
  }

  /**
   * Called when the active Boss's current word is typed cleanly.
   * Returns `{ defeated: true, boss }` if Boss is now destroyed, else advances word.
   */
  applyBossWordHit(): { defeated: boolean; boss: BossEntity | null; damageDealt: number } {
    const boss = this.activeBoss;
    if (!boss) return { defeated: false, boss: null, damageDealt: 0 };

    const damagePerWord = boss.maxHp / boss.words.length;
    const prevHp = boss.currentHp;
    boss.currentHp = Math.max(0, boss.currentHp - damagePerWord);
    boss.hitFlashTimer = 0.22;
    boss.recoilOffsetY = BOSS_WORD_RECOIL_PX;
    boss.y = Math.max(this.getBossTopMinY(), boss.y - BOSS_WORD_RECOIL_PX * 0.65);
    boss.typedIndex = 0;
    boss.currentWordIndex++;

    const isLastWord = boss.currentWordIndex >= boss.words.length;
    const isHpEmpty = boss.currentHp <= 0.01;

    if (isLastWord || isHpEmpty) {
      boss.currentHp = 0;
      const defeatedBoss = boss;
      this.activeBoss = null;
      this.phaseTimer = WAVE_CLEAR_SEC;
      this.waveClearReason = 'victory';
      return {
        defeated: true,
        boss: defeatedBoss,
        damageDealt: prevHp,
      };
    }

    boss.wordSwitchFlash = 0.3;
    return {
      defeated: false,
      boss,
      damageDealt: prevHp - boss.currentHp,
    };
  }

  applyBossEmpDamage(damage: number): void {
    const boss = this.activeBoss;
    if (!boss) return;
    boss.currentHp = Math.max(boss.maxHp * 0.1, boss.currentHp - Math.max(0, damage));
    boss.stunTimer = EMP_BOSS_STUN_SEC;
    boss.hitFlashTimer = 0.35;
    boss.recoilOffsetY = EMP_BOSS_KNOCKBACK_PX;
    boss.y = Math.max(this.getBossTopMinY(), boss.y - EMP_BOSS_KNOCKBACK_PX);
  }

  removeWordById(id: number): WordEntity | null {
    const idx = this.activeWords.findIndex((w) => w.id === id);
    if (idx === -1) return null;
    const [removed] = this.activeWords.splice(idx, 1);
    return removed;
  }

  clearAllNormalWords(): WordEntity[] {
    const removed: WordEntity[] = [];
    const remaining: WordEntity[] = [];
    for (const w of this.activeWords) {
      if (w.kind === 'normal') {
        removed.push(w);
      } else {
        remaining.push(w);
      }
    }
    this.activeWords = remaining;
    return removed;
  }

  reclampEntities(): void {
    for (const word of this.activeWords) {
      const m = this.measureWord(word.text, word.kind === 'powerup', word.meaning);
      word.width = m.width;
      word.height = m.height;
      const minX = ARENA_SIDE_MARGIN_PX + word.width / 2;
      const maxX = Math.max(minX, this.arenaWidth - ARENA_SIDE_MARGIN_PX - word.width / 2);
      word.x = Math.min(maxX, Math.max(minX, word.x));
    }

    if (this.activeBoss) {
      const bossWidth = this.computeBossWidth(this.activeBoss.words, this.activeBoss.wordMeanings);
      this.activeBoss.width = bossWidth;
      const minX = ARENA_SIDE_MARGIN_PX + bossWidth / 2;
      const maxX = Math.max(minX, this.arenaWidth - ARENA_SIDE_MARGIN_PX - bossWidth / 2);
      this.activeBoss.x = Math.min(maxX, Math.max(minX, this.arenaWidth / 2));
      this.activeBoss.x = Math.min(maxX, Math.max(minX, this.activeBoss.x));
    }
  }

  countNormalWords(): number {
    let count = 0;
    for (const w of this.activeWords) {
      if (w.kind === 'normal') count++;
    }
    return count;
  }

  private getBossTopMinY(): number {
    return 76;
  }

  private shouldSpawnPowerUp(inBossFight: boolean): boolean {
    if (this.wordsSincePowerUp < POWERUP_MIN_GAP) return false;
    if (!inBossFight && this.wavePowerUpsSpawned === 0 && this.waveSpawnedNormal >= POWERUP_PITY_GAP) {
      return true;
    }
    const chance = inBossFight ? POWERUP_BASE_CHANCE * 0.9 : POWERUP_BASE_CHANCE;
    return this.rng() < chance;
  }

  private pickPowerUpType(hpRatio: number): PowerUpType {
    // Increase Heal weight subtly when HP < 50% for exciting comeback potential
    const healWeight = hpRatio < 0.5 ? 0.5 : 0.3;
    const freezeWeight = hpRatio < 0.5 ? 0.25 : 0.35;
    const r = this.rng();
    if (r < healWeight) return 'heal';
    if (r < healWeight + freezeWeight) return 'freeze';
    return 'emp';
  }

  private pickTier(): WordTier {
    const weights = getTierWeights(this.difficulty, this.wave);
    const r = this.rng();
    if (r < weights.short) return 'short';
    if (r < weights.short + weights.medium) return 'medium';
    if (r < weights.short + weights.medium + weights.long) return 'long';
    return 'elite';
  }

  private getActiveFirstLetterCounts(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const w of this.activeWords) {
      const ch = w.text[0]?.toLowerCase();
      if (ch) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    if (this.activeBoss && this.activeBoss.currentWordIndex < this.activeBoss.words.length) {
      const bw = this.activeBoss.words[this.activeBoss.currentWordIndex];
      const ch = bw?.[0]?.toLowerCase();
      if (ch) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    return counts;
  }

  private getActiveTextSet(): Set<string> {
    const set = new Set<string>();
    for (const w of this.activeWords) set.add(w.text);
    if (this.activeBoss) {
      for (const bw of this.activeBoss.words) set.add(bw);
    }
    return set;
  }

  private spawnWord(isPowerUp: boolean, hpRatio: number, flankingBoss: boolean): WordEntity {
    const powerUpType = isPowerUp ? this.pickPowerUpType(hpRatio) : undefined;
    const tier: WordTier = isPowerUp
      ? this.rng() < 0.5
        ? 'short'
        : 'medium'
      : this.pickTier();

    const text = this.wordlistService.pickWord(
      tier,
      this.getActiveFirstLetterCounts(),
      this.getActiveTextSet(),
    );
    const meaning = this.wordlistService.getMeaning(text);

    const measured = this.measureWord(text, isPowerUp, meaning);
    const x = this.chooseSafeSpawnX(measured.width, flankingBoss);
    const fallTimeSec = getFallTimeSec(this.difficulty, this.wave);
    const baseSpeedNorm = 1 / fallTimeSec;
    let speedVariance = isPowerUp ? 0.9 : 0.92 + this.rng() * 0.16;

    // Prevent a newly spawned faster word in the same column from overtaking one just ahead
    for (const other of this.activeWords) {
      const horizontalOverlap = Math.abs(other.x - x) < (other.width + measured.width) * 0.55;
      if (horizontalOverlap && other.y < this.arenaHeight * 0.45) {
        const otherSpeed = other.baseSpeedNorm * other.speedVariance;
        const mySpeed = baseSpeedNorm * speedVariance;
        if (mySpeed > otherSpeed) {
          speedVariance = (otherSpeed / baseSpeedNorm) * 0.96;
        }
      }
    }

    const entity: WordEntity = {
      id: this.nextEntityId++,
      text,
      meaning: meaning || undefined,
      typedIndex: 0,
      x,
      y: SPAWN_TOP_Y_PX,
      width: measured.width,
      height: measured.height,
      baseSpeedNorm,
      speedVariance,
      kind: isPowerUp ? 'powerup' : 'normal',
      powerUpType,
      spawnTime: this.elapsedClock,
      mistypeTimer: 0,
    };

    this.activeWords.push(entity);
    if (isPowerUp) {
      this.wordsSincePowerUp = 0;
      this.wavePowerUpsSpawned++;
    } else {
      this.wordsSincePowerUp++;
    }

    return entity;
  }

  private chooseSafeSpawnX(width: number, flankingBoss: boolean): number {
    const minX = ARENA_SIDE_MARGIN_PX + width / 2;
    const maxX = Math.max(minX, this.arenaWidth - ARENA_SIDE_MARGIN_PX - width / 2);
    if (maxX <= minX) return this.arenaWidth / 2;

    const boss = flankingBoss ? this.activeBoss : null;
    const candidateCount = 12;
    let bestX = minX + this.rng() * (maxX - minX);
    let bestScore = -Infinity;

    for (let i = 0; i < candidateCount; i++) {
      const frac = i / (candidateCount - 1);
      const jitter = ((this.rng() - 0.5) * (maxX - minX)) / (candidateCount * 1.4);
      const cx = Math.min(maxX, Math.max(minX, minX + frac * (maxX - minX) + jitter));

      let minClearance = Infinity;
      let penalty = 0;

      // Avoid Boss horizontal span during Boss Fight so parallel words flank cleanly
      if (boss) {
        const bossGap = Math.abs(cx - boss.x) - (width / 2 + boss.width / 2 + 16);
        if (bossGap < 0) {
          penalty += 1000 + Math.abs(bossGap) * 4;
        }
        minClearance = Math.min(minClearance, bossGap);
      }

      for (const other of this.activeWords) {
        if (other.y > this.arenaHeight * 0.52) continue;
        const hGap = Math.abs(cx - other.x) - (width / 2 + other.width / 2 + 14);
        const vFactor = other.y < 140 ? 1.5 : 0.7;
        if (hGap < 0) {
          penalty += (120 + Math.abs(hGap) * 2) * vFactor;
        }
        minClearance = Math.min(minClearance, hGap * vFactor);
      }

      const score =
        (Number.isFinite(minClearance) ? minClearance : 240) - penalty + this.rng() * 18;
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
      }
    }

    return bestX;
  }

  private computeBossWidth(words: readonly string[], wordMeanings?: readonly string[]): number {
    const longestWordLen = words.reduce((acc, w) => Math.max(acc, w.length), 6);
    const longestMeaningLen = wordMeanings
      ? wordMeanings.reduce((acc, m) => Math.max(acc, m.length), 0)
      : 0;
    const ideal = Math.max(296, longestWordLen * 18 + 90, longestMeaningLen * 7.8 + 84);
    const maxSafe = Math.max(260, this.arenaWidth - ARENA_SIDE_MARGIN_PX * 2 - 20);
    return Math.min(390, Math.min(ideal, maxSafe));
  }

  private spawnBoss(): BossEntity {
    const wordCount = getBossWordCount(this.difficulty, this.wave);
    const words = this.wordlistService.pickBossWordChain(wordCount, this.difficulty, this.wave);
    const wordMeanings = words.map((w) => this.wordlistService.getMeaning(w));
    const maxHp = wordCount * 100;
    const width = this.computeBossWidth(words, wordMeanings);
    const name = BOSS_NAMES[(this.wave - 1) % BOSS_NAMES.length];
    const fallTimeSec = getBossFallTimeSec(this.difficulty, this.wave);

    return {
      id: this.nextEntityId++,
      name,
      wave: this.wave,
      words,
      wordMeanings,
      currentWordIndex: 0,
      typedIndex: 0,
      maxHp,
      currentHp: maxHp,
      displayHp: maxHp,
      x: this.arenaWidth / 2,
      y: this.getBossTopMinY() + 18,
      width,
      height: 128,
      baseSpeedNorm: 1 / fallTimeSec,
      stunTimer: 0,
      hitFlashTimer: 0,
      mistypeTimer: 0,
      recoilOffsetY: 0,
      wordSwitchFlash: 0,
    };
  }
}
