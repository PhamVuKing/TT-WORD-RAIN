import { ALL_DEFAULT_WORDS, DEFAULT_WORD_TIERS } from '../config/defaultWords';
import type {
  CustomWordlistData,
  Difficulty,
  WordlistMode,
  WordTier,
} from '../types/game';

export interface ParsedWordlistResult {
  words: string[];
  rejectedCount: number;
  duplicateCount: number;
}

const VALID_WORD_REGEX = /^[a-z0-9](?:[a-z0-9'-]*[a-z0-9])?$/;
const MAX_WORD_LENGTH = 22;
const MAX_HISTORY_SIZE = 60;

export function parseCustomWordlist(rawText: string): ParsedWordlistResult {
  if (!rawText || typeof rawText !== 'string') {
    return { words: [], rejectedCount: 0, duplicateCount: 0 };
  }

  const tokens = rawText.split(/[\r\n,;\t\s]+/);
  const seen = new Set<string>();
  const words: string[] = [];
  let rejectedCount = 0;
  let duplicateCount = 0;

  for (const token of tokens) {
    if (!token) continue;
    const stripped = token
      .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '')
      .toLowerCase();

    if (!stripped) {
      rejectedCount++;
      continue;
    }

    if (stripped.length < 1 || stripped.length > MAX_WORD_LENGTH || !VALID_WORD_REGEX.test(stripped)) {
      rejectedCount++;
      continue;
    }

    if (seen.has(stripped)) {
      duplicateCount++;
      continue;
    }

    seen.add(stripped);
    words.push(stripped);
  }

  return { words, rejectedCount, duplicateCount };
}

function getTierForLength(length: number): WordTier {
  if (length <= 4) return 'short';
  if (length <= 6) return 'medium';
  if (length <= 9) return 'long';
  return 'elite';
}

export class WordlistService {
  private customData: CustomWordlistData;
  private customBuckets: Record<WordTier, string[]> = {
    short: [],
    medium: [],
    long: [],
    elite: [],
  };
  private recentHistory: string[] = [];
  private readonly rng: () => number;

  constructor(initialData?: CustomWordlistData, rng: () => number = Math.random) {
    this.rng = rng;
    this.customData = initialData
      ? {
          mode: initialData.mode,
          rawText: initialData.rawText,
          words: [...initialData.words],
          updatedAt: initialData.updatedAt,
        }
      : { mode: 'default', rawText: '', words: [], updatedAt: 0 };
    this.rebuildCustomBuckets();
  }

  getData(): CustomWordlistData {
    return {
      mode: this.customData.mode,
      rawText: this.customData.rawText,
      words: [...this.customData.words],
      updatedAt: this.customData.updatedAt,
    };
  }

  getMode(): WordlistMode {
    return this.customData.mode;
  }

  getEffectiveMode(): WordlistMode {
    if (this.customData.words.length === 0) {
      return 'default';
    }
    return this.customData.mode;
  }

  getActiveWordCount(): number {
    const mode = this.getEffectiveMode();
    if (mode === 'default') return ALL_DEFAULT_WORDS.length;
    if (mode === 'custom_only') return this.customData.words.length;
    const merged = new Set<string>([...ALL_DEFAULT_WORDS, ...this.customData.words]);
    return merged.size;
  }

  setCustomWordlist(data: CustomWordlistData): void {
    this.customData = {
      mode: data.mode,
      rawText: data.rawText,
      words: [...data.words],
      updatedAt: data.updatedAt,
    };
    this.rebuildCustomBuckets();
    this.resetSessionHistory();
  }

  resetSessionHistory(): void {
    this.recentHistory = [];
  }

  pickWord(
    tier: WordTier,
    activeFirstLetters: ReadonlyMap<string, number>,
    excludeSet?: ReadonlySet<string>,
  ): string {
    const mode = this.getEffectiveMode();
    let pool: readonly string[];

    if (mode === 'default') {
      pool = DEFAULT_WORD_TIERS[tier];
    } else if (mode === 'custom_only') {
      const bucket = this.customBuckets[tier];
      pool = bucket.length > 0 ? bucket : this.customData.words;
    } else {
      // Mixed mode: ~45% custom words, ~55% default words so custom vocabulary feels prominent
      const useCustom = this.customData.words.length > 0 && this.rng() < 0.45;
      if (useCustom) {
        const bucket = this.customBuckets[tier];
        pool = bucket.length > 0 ? bucket : this.customData.words;
      } else {
        pool = DEFAULT_WORD_TIERS[tier];
      }
    }

    if (pool.length === 0) {
      pool = ALL_DEFAULT_WORDS;
    }

    const chosen = this.selectWithConstraints(pool, activeFirstLetters, excludeSet);
    this.recordHistory(chosen, pool.length);
    return chosen;
  }

  pickBossWordChain(count: number, difficulty: Difficulty, wave: number): string[] {
    const chain: string[] = [];
    const usedInChain = new Set<string>();
    const preferredTiers = this.getBossTierOrder(difficulty, wave);
    const mode = this.getEffectiveMode();

    for (let i = 0; i < count; i++) {
      let pool: readonly string[];

      if (mode === 'custom_only') {
        // Strictly use custom words; prefer longer ones if available
        const longer = this.customData.words.filter((w) => w.length >= 6);
        const preferred = i === count - 1 && longer.length > 0 ? longer : this.customData.words;
        pool = preferred.length > 0 ? preferred : ALL_DEFAULT_WORDS;
      } else if (mode === 'mixed' && this.customData.words.length > 0 && this.rng() < 0.45) {
        const tier = preferredTiers[Math.min(i, preferredTiers.length - 1)];
        const bucket = this.customBuckets[tier];
        pool = bucket.length > 0 ? bucket : this.customData.words;
      } else {
        const tier = preferredTiers[Math.min(i, preferredTiers.length - 1)];
        pool = DEFAULT_WORD_TIERS[tier];
      }

      const emptyMap = new Map<string, number>();
      const candidate = this.selectWithConstraints(pool, emptyMap, usedInChain);
      chain.push(candidate);
      usedInChain.add(candidate);
      this.recordHistory(candidate, pool.length);
    }

    return chain;
  }

  private getBossTierOrder(difficulty: Difficulty, wave: number): WordTier[] {
    if (difficulty === 'easy' && wave === 1) {
      return ['medium', 'medium', 'long', 'long', 'elite'];
    }
    if (difficulty === 'hard' || wave >= 3) {
      return ['long', 'long', 'elite', 'elite', 'elite'];
    }
    return ['medium', 'long', 'long', 'elite', 'elite'];
  }

  private selectWithConstraints(
    pool: readonly string[],
    activeFirstLetters: ReadonlyMap<string, number>,
    excludeSet?: ReadonlySet<string>,
  ): string {
    if (pool.length === 1) return pool[0];

    const maxHistory = Math.min(MAX_HISTORY_SIZE, Math.max(0, pool.length - 2));
    const recentSlice = maxHistory > 0 ? new Set(this.recentHistory.slice(-maxHistory)) : new Set<string>();

    // Pass 1: not excluded, not in recent history, first letter count < 2
    let candidates = pool.filter(
      (w) =>
        (!excludeSet || !excludeSet.has(w)) &&
        !recentSlice.has(w) &&
        (activeFirstLetters.get(w[0]) ?? 0) < 2,
    );

    // Pass 2: not excluded, not in recent history
    if (candidates.length === 0) {
      candidates = pool.filter((w) => (!excludeSet || !excludeSet.has(w)) && !recentSlice.has(w));
    }

    // Pass 3: not excluded, prefer low first-letter count
    if (candidates.length === 0) {
      candidates = pool.filter(
        (w) => (!excludeSet || !excludeSet.has(w)) && (activeFirstLetters.get(w[0]) ?? 0) < 2,
      );
    }

    // Pass 4: not excluded
    if (candidates.length === 0) {
      candidates = pool.filter((w) => !excludeSet || !excludeSet.has(w));
    }

    // Pass 5: entire pool (handles tiny 1-2 word custom lists cleanly)
    if (candidates.length === 0) {
      candidates = [...pool];
    }

    const idx = Math.floor(this.rng() * candidates.length);
    return candidates[Math.min(idx, candidates.length - 1)];
  }

  private recordHistory(word: string, poolSize: number): void {
    this.recentHistory.push(word);
    const maxCap = Math.min(MAX_HISTORY_SIZE, Math.max(4, poolSize));
    if (this.recentHistory.length > maxCap * 2) {
      this.recentHistory = this.recentHistory.slice(-MAX_HISTORY_SIZE);
    }
  }

  private rebuildCustomBuckets(): void {
    const buckets: Record<WordTier, string[]> = {
      short: [],
      medium: [],
      long: [],
      elite: [],
    };
    for (const word of this.customData.words) {
      buckets[getTierForLength(word.length)].push(word);
    }
    this.customBuckets = buckets;
  }
}
