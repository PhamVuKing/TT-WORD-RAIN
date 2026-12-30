import type { Difficulty, DifficultyConfig, TierWeights } from '../types/game';

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  beginner: {
    id: 'beginner',
    label: 'BEGINNER',
    subtitle: 'Rơi rất chậm, từ ngắn chủ đạo, máu cao, lý tưởng cho người mới',
    maxHp: 200,
    normalDamage: 8,
    bossDamage: 25,
    baseFallTimeSec: 18.5,
    waveSpeedGain: 0.04,
    minFallTimeSec: 10.0,
    baseSpawnIntervalSec: 3.1,
    waveSpawnStepSec: 0.06,
    minSpawnIntervalSec: 1.75,
    baseMaxWords: 4,
    maxWordsCap: 7,
    scoreMultiplier: 0.7,
    freezeDurationSec: 7.0,
    healAmount: 45,
    bossBaseWords: 2,
    bossWordStep: 0.5,
    bossMaxWords: 6,
    bossBaseFallTimeSec: 32,
    bossMinFallTimeSec: 22,
  },
  easy: {
    id: 'easy',
    label: 'EASY',
    subtitle: 'Tốc độ nhẹ nhàng, nhiều máu, phù hợp làm quen',
    maxHp: 150,
    normalDamage: 12,
    bossDamage: 35,
    baseFallTimeSec: 13.5,
    waveSpeedGain: 0.055,
    minFallTimeSec: 7.0,
    baseSpawnIntervalSec: 2.4,
    waveSpawnStepSec: 0.08,
    minSpawnIntervalSec: 1.25,
    baseMaxWords: 5,
    maxWordsCap: 10,
    scoreMultiplier: 1.0,
    freezeDurationSec: 6.0,
    healAmount: 35,
    bossBaseWords: 3,
    bossWordStep: 0.75,
    bossMaxWords: 9,
    bossBaseFallTimeSec: 26,
    bossMinFallTimeSec: 16,
  },
  normal: {
    id: 'normal',
    label: 'NORMAL',
    subtitle: 'Cân bằng tốc độ, lượng máu và nhịp tiến Wave',
    maxHp: 100,
    normalDamage: 15,
    bossDamage: 40,
    baseFallTimeSec: 10.5,
    waveSpeedGain: 0.07,
    minFallTimeSec: 5.2,
    baseSpawnIntervalSec: 1.85,
    waveSpawnStepSec: 0.09,
    minSpawnIntervalSec: 0.95,
    baseMaxWords: 7,
    maxWordsCap: 13,
    scoreMultiplier: 1.5,
    freezeDurationSec: 5.0,
    healAmount: 25,
    bossBaseWords: 4,
    bossWordStep: 1.0,
    bossMaxWords: 10,
    bossBaseFallTimeSec: 24,
    bossMinFallTimeSec: 15,
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    subtitle: 'Rơi nhanh, mật độ dày, từ dài sớm, điểm thưởng cao',
    maxHp: 75,
    normalDamage: 18,
    bossDamage: 40,
    baseFallTimeSec: 8.2,
    waveSpeedGain: 0.085,
    minFallTimeSec: 4.2,
    baseSpawnIntervalSec: 1.4,
    waveSpawnStepSec: 0.08,
    minSpawnIntervalSec: 0.72,
    baseMaxWords: 9,
    maxWordsCap: 16,
    scoreMultiplier: 2.2,
    freezeDurationSec: 4.5,
    healAmount: 20,
    bossBaseWords: 5,
    bossWordStep: 1.0,
    bossMaxWords: 12,
    bossBaseFallTimeSec: 22,
    bossMinFallTimeSec: 14,
  },
};

export const BOSS_WARNING_SEC = 2.2;
export const WAVE_CLEAR_SEC = 2.0;
export const WAVE_BREACH_CLEAR_SEC = 1.8;
export const FREEZE_THAW_SEC = 0.8;
export const FREEZE_SPEED_FACTOR = 0.1;
export const FREEZE_SPAWN_FACTOR = 0.2;
export const EMP_BOSS_STUN_SEC = 1.5;
export const EMP_BOSS_KNOCKBACK_PX = 30;
export const EMP_BOSS_DAMAGE_RATIO = 0.25;
export const EMP_BOSS_MIN_HP_RATIO = 0.1;
export const BOSS_WORD_RECOIL_PX = 22;
export const BOSS_PARALLEL_SPAWN_RATE = 0.65;
export const POWERUP_MIN_GAP = 4;
export const POWERUP_PITY_GAP = 9;
export const POWERUP_BASE_CHANCE = 0.14;
export const ARENA_SIDE_MARGIN_PX = 24;
export const DANGER_LINE_OFFSET_PX = 44;
export const SPAWN_TOP_Y_PX = 28;
export const MAX_DT_SEC = 0.05;
export const MISTYPE_SHAKE_SEC = 0.22;

export function getWaveQuota(wave: number): number {
  const safeWave = Math.max(1, Math.floor(wave));
  return Math.min(36, 12 + (safeWave - 1) * 4);
}

export function getFallTimeSec(difficulty: Difficulty, wave: number): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const safeWave = Math.max(1, wave);
  return Math.max(
    cfg.minFallTimeSec,
    cfg.baseFallTimeSec / Math.pow(1 + cfg.waveSpeedGain, safeWave - 1),
  );
}

export function getSpawnIntervalSec(difficulty: Difficulty, wave: number): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const safeWave = Math.max(1, wave);
  return Math.max(
    cfg.minSpawnIntervalSec,
    cfg.baseSpawnIntervalSec - (safeWave - 1) * cfg.waveSpawnStepSec,
  );
}

export function getMaxActiveWords(difficulty: Difficulty, wave: number): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const safeWave = Math.max(1, wave);
  return Math.min(cfg.maxWordsCap, cfg.baseMaxWords + Math.floor((safeWave - 1) * 0.8));
}

export function getBossWordCount(difficulty: Difficulty, wave: number): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const safeWave = Math.max(1, wave);
  return Math.min(cfg.bossMaxWords, cfg.bossBaseWords + Math.floor((safeWave - 1) * cfg.bossWordStep));
}

export function getBossFallTimeSec(difficulty: Difficulty, wave: number): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const safeWave = Math.max(1, wave);
  return Math.max(cfg.bossMinFallTimeSec, cfg.bossBaseFallTimeSec - (safeWave - 1) * 0.7);
}

export function getTierWeights(difficulty: Difficulty, wave: number): TierWeights {
  const w = Math.max(0, wave - 1);

  if (difficulty === 'beginner') {
    const short = Math.max(40, 85 - w * 6);
    const medium = Math.min(45, 15 + w * 4.5);
    const long = Math.min(18, w >= 2 ? (w - 1) * 2.5 : 0);
    const elite = Math.min(5, w >= 5 ? (w - 4) * 1.2 : 0);
    return normalizeWeights({ short, medium, long, elite });
  }

  if (difficulty === 'easy') {
    const short = Math.max(20, 70 - w * 7);
    const medium = Math.min(45, 25 + w * 2.5);
    const long = Math.min(28, 5 + w * 3.2);
    const elite = Math.min(12, w >= 2 ? (w - 1) * 1.8 : 0);
    return normalizeWeights({ short, medium, long, elite });
  }

  if (difficulty === 'normal') {
    const short = Math.max(10, 45 - w * 6);
    const medium = Math.max(28, 45 - w * 2);
    const long = Math.min(42, 10 + w * 4.5);
    const elite = Math.min(22, w >= 1 ? w * 3 : 0);
    return normalizeWeights({ short, medium, long, elite });
  }

  // Hard
  const short = Math.max(5, 20 - w * 3);
  const medium = Math.max(20, 50 - w * 4);
  const long = Math.min(45, 25 + w * 3);
  const elite = Math.min(35, 5 + w * 4);
  return normalizeWeights({ short, medium, long, elite });
}

function normalizeWeights(raw: TierWeights): TierWeights {
  const total = raw.short + raw.medium + raw.long + raw.elite;
  if (total <= 0) {
    return { short: 0.25, medium: 0.25, long: 0.25, elite: 0.25 };
  }
  return {
    short: raw.short / total,
    medium: raw.medium / total,
    long: raw.long / total,
    elite: raw.elite / total,
  };
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 120) return 4.0;
  if (combo >= 80) return 3.0;
  if (combo >= 50) return 2.5;
  if (combo >= 25) return 2.0;
  if (combo >= 10) return 1.5;
  return 1.0;
}

export function calcWordScore(
  wordLength: number,
  wave: number,
  comboMult: number,
  diffMult: number,
  isBossWord = false,
): number {
  const base = isBossWord ? wordLength * 15 + wave * 8 : wordLength * 10 + wave * 5;
  return Math.round(base * comboMult * diffMult);
}

export function calcBossBounty(wave: number, diffMult: number): number {
  return Math.round((500 + wave * 150) * diffMult);
}

export function calcEmpWordScore(wordLength: number, wave: number, diffMult: number): number {
  return Math.round((wordLength * 10 + wave * 5) * diffMult);
}

export function calcOverhealBonus(
  excessHp: number,
  healAmount: number,
  diffMult: number,
): number {
  if (excessHp <= 0 || healAmount <= 0) return 0;
  return Math.round((excessHp / healAmount) * 300 * diffMult);
}

/**
 * EMP deals 25% of Boss Max HP, clamped so resulting Boss HP is always >= 10% of Max HP.
 */
export function calcEmpBossDamage(bossCurrentHp: number, bossMaxHp: number): number {
  if (bossCurrentHp <= 0 || bossMaxHp <= 0) return 0;
  const rawDamage = bossMaxHp * EMP_BOSS_DAMAGE_RATIO;
  const minRemaining = bossMaxHp * EMP_BOSS_MIN_HP_RATIO;
  const clampedRemaining = Math.max(minRemaining, bossCurrentHp - rawDamage);
  return Math.max(0, bossCurrentHp - clampedRemaining);
}

export function getFreezeSpeedMultiplier(freezeRemaining: number): number {
  if (freezeRemaining <= 0) return 1;
  if (freezeRemaining >= FREEZE_THAW_SEC) return FREEZE_SPEED_FACTOR;
  const t = 1 - freezeRemaining / FREEZE_THAW_SEC; // 0 -> 1 during thaw
  return FREEZE_SPEED_FACTOR + (1 - FREEZE_SPEED_FACTOR) * (t * t);
}
