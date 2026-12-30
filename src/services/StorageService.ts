import type {
  AudioSettings,
  CustomWordlistData,
  Difficulty,
  HighScoresMap,
} from '../types/game';

const STORAGE_KEYS = {
  highScores: 'tt_word_rain_highscores_v1',
  wordlist: 'tt_word_rain_wordlist_v1',
  audio: 'tt_word_rain_audio_v1',
} as const;

const DEFAULT_HIGH_SCORES: HighScoresMap = {
  beginner: 0,
  easy: 0,
  normal: 0,
  hard: 0,
};

const DEFAULT_WORDLIST_DATA: CustomWordlistData = {
  mode: 'default',
  rawText: '',
  words: [],
  meanings: {},
  updatedAt: 0,
};

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterMuted: false,
  bgmMuted: false,
  sfxMuted: false,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class StorageService {
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? getBrowserStorage() : storage;
  }

  loadHighScores(): HighScoresMap {
    const parsed = this.readJson<Partial<HighScoresMap>>(STORAGE_KEYS.highScores);
    return {
      beginner: sanitizeNonNegInt(parsed?.beginner),
      easy: sanitizeNonNegInt(parsed?.easy),
      normal: sanitizeNonNegInt(parsed?.normal),
      hard: sanitizeNonNegInt(parsed?.hard),
    };
  }

  saveHighScore(difficulty: Difficulty, score: number): HighScoresMap {
    const current = this.loadHighScores();
    const safeScore = sanitizeNonNegInt(score);
    if (safeScore > current[difficulty]) {
      current[difficulty] = safeScore;
      this.writeJson(STORAGE_KEYS.highScores, current);
    }
    return current;
  }

  loadCustomWordlist(): CustomWordlistData {
    const parsed = this.readJson<Partial<CustomWordlistData>>(STORAGE_KEYS.wordlist);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_WORDLIST_DATA, words: [], meanings: {} };
    }

    const mode =
      parsed.mode === 'custom_only' || parsed.mode === 'mixed' || parsed.mode === 'default'
        ? parsed.mode
        : 'default';
    const rawText = typeof parsed.rawText === 'string' ? parsed.rawText : '';
    const words = Array.isArray(parsed.words)
      ? parsed.words.filter((w): w is string => typeof w === 'string' && w.length > 0)
      : [];
    const meanings: Record<string, string> = {};
    if (parsed.meanings && typeof parsed.meanings === 'object' && !Array.isArray(parsed.meanings)) {
      for (const [k, v] of Object.entries(parsed.meanings)) {
        if (typeof k === 'string' && typeof v === 'string') {
          const cleanKey = k.trim().toLowerCase();
          const cleanVal = v.trim();
          if (cleanKey && cleanVal) {
            meanings[cleanKey] = cleanVal;
          }
        }
      }
    }
    const updatedAt = sanitizeNonNegInt(parsed.updatedAt);

    return { mode, rawText, words, meanings, updatedAt };
  }

  saveCustomWordlist(data: CustomWordlistData): void {
    this.writeJson(STORAGE_KEYS.wordlist, {
      mode: data.mode,
      rawText: data.rawText,
      words: [...data.words],
      meanings: data.meanings ? { ...data.meanings } : {},
      updatedAt: data.updatedAt,
    });
  }

  resetCustomWordlist(): CustomWordlistData {
    try {
      this.storage?.removeItem(STORAGE_KEYS.wordlist);
    } catch {
      // Ignore storage errors (private mode / quota)
    }
    return { ...DEFAULT_WORDLIST_DATA, words: [], meanings: {} };
  }

  loadAudioSettings(): AudioSettings {
    const parsed = this.readJson<Partial<AudioSettings>>(STORAGE_KEYS.audio);
    return {
      masterMuted: Boolean(parsed?.masterMuted ?? DEFAULT_AUDIO_SETTINGS.masterMuted),
      bgmMuted: Boolean(parsed?.bgmMuted ?? DEFAULT_AUDIO_SETTINGS.bgmMuted),
      sfxMuted: Boolean(parsed?.sfxMuted ?? DEFAULT_AUDIO_SETTINGS.sfxMuted),
    };
  }

  saveAudioSettings(settings: AudioSettings): void {
    this.writeJson(STORAGE_KEYS.audio, {
      masterMuted: Boolean(settings.masterMuted),
      bgmMuted: Boolean(settings.bgmMuted),
      sfxMuted: Boolean(settings.sfxMuted),
    });
  }

  private readJson<T>(key: string): T | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private writeJson(key: string, value: unknown): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / security errors gracefully
    }
  }
}

function sanitizeNonNegInt(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return 0;
  return Math.floor(val);
}

export { DEFAULT_HIGH_SCORES, DEFAULT_AUDIO_SETTINGS, DEFAULT_WORDLIST_DATA };
