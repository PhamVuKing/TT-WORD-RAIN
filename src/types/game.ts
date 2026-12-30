export type Difficulty = 'beginner' | 'easy' | 'normal' | 'hard';

export type GamePhase =
  | 'START'
  | 'PLAYING'
  | 'BOSS_WARNING'
  | 'BOSS_FIGHT'
  | 'WAVE_CLEAR'
  | 'PAUSED'
  | 'GAME_OVER';

export type ActiveGamePhase = 'PLAYING' | 'BOSS_WARNING' | 'BOSS_FIGHT' | 'WAVE_CLEAR';

export type PowerUpType = 'freeze' | 'emp' | 'heal';

export type WordlistMode = 'default' | 'custom_only' | 'mixed';

export type WordTier = 'short' | 'medium' | 'long' | 'elite';

export type PauseReason = 'manual' | 'blur';

export interface WordEntity {
  id: number;
  text: string;
  meaning?: string;
  typedIndex: number;
  /** Center X in CSS pixels relative to arena canvas width */
  x: number;
  /** Center Y in CSS pixels relative to arena canvas height */
  y: number;
  width: number;
  height: number;
  /** Normalized speed (fraction of fallHeight traversed per second) */
  baseSpeedNorm: number;
  speedVariance: number;
  kind: 'normal' | 'powerup';
  powerUpType?: PowerUpType;
  spawnTime: number;
  mistypeTimer: number;
}

export interface BossEntity {
  id: number;
  name: string;
  wave: number;
  words: string[];
  wordMeanings?: string[];
  currentWordIndex: number;
  typedIndex: number;
  maxHp: number;
  currentHp: number;
  displayHp: number;
  /** Center X in CSS pixels */
  x: number;
  /** Center Y in CSS pixels */
  y: number;
  width: number;
  height: number;
  baseSpeedNorm: number;
  stunTimer: number;
  hitFlashTimer: number;
  mistypeTimer: number;
  recoilOffsetY: number;
  wordSwitchFlash: number;
}

export type LockedTarget =
  | { kind: 'word'; id: number }
  | { kind: 'boss'; id: number }
  | null;

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  subtitle: string;
  maxHp: number;
  normalDamage: number;
  bossDamage: number;
  baseFallTimeSec: number;
  waveSpeedGain: number;
  minFallTimeSec: number;
  baseSpawnIntervalSec: number;
  waveSpawnStepSec: number;
  minSpawnIntervalSec: number;
  baseMaxWords: number;
  maxWordsCap: number;
  scoreMultiplier: number;
  freezeDurationSec: number;
  healAmount: number;
  bossBaseWords: number;
  bossWordStep: number;
  bossMaxWords: number;
  bossBaseFallTimeSec: number;
  bossMinFallTimeSec: number;
}

export interface TierWeights {
  short: number;
  medium: number;
  long: number;
  elite: number;
}

export interface GameStats {
  difficulty: Difficulty;
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  hp: number;
  maxHp: number;
  wave: number;
  waveProgress: number; // 0..1
  waveSpawned: number;
  waveQuota: number;
  combo: number;
  maxCombo: number;
  comboMultiplier: number;
  wpm: number;
  accuracy: number;
  correctChars: number;
  mistypeChars: number;
  wordsDestroyed: number;
  bossesDefeated: number;
  activePlaySeconds: number;
  freezeRemaining: number;
  freezeDuration: number;
}

export interface AudioSettings {
  masterMuted: boolean;
  bgmMuted: boolean;
  sfxMuted: boolean;
}

export interface CustomWordlistData {
  mode: WordlistMode;
  rawText: string;
  words: string[];
  meanings?: Record<string, string>;
  updatedAt: number;
}

export type HighScoresMap = Record<Difficulty, number>;

export interface HudSnapshot {
  phase: GamePhase;
  pauseReason: PauseReason;
  stats: GameStats;
  audio: AudioSettings;
  wordlistMode: WordlistMode;
  effectiveWordlistMode: WordlistMode;
  activeWordCount: number;
  bossActive: boolean;
}
