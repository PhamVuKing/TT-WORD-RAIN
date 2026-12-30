import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_CONFIGS,
  calcEmpBossDamage,
  calcOverhealBonus,
  getBossWordCount,
  getComboMultiplier,
  getFallTimeSec,
  getSpawnIntervalSec,
  getTierWeights,
  getWaveQuota,
} from '../src/config/balance';
import {
  ALL_DEFAULT_WORDS,
  DEFAULT_WORD_MEANINGS,
  DEFAULT_WORD_TIERS,
} from '../src/config/defaultWords';
import { ScoreTracker } from '../src/core/ScoreTracker';
import { TypingController } from '../src/core/TypingController';
import { WaveManager } from '../src/core/WaveManager';
import { StorageService, type StorageLike } from '../src/services/StorageService';
import { WordlistService, parseCustomWordlist } from '../src/services/WordlistService';
import type { BossEntity, WordEntity } from '../src/types/game';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeWord(partial: Partial<WordEntity> & { id: number; text: string; y: number }): WordEntity {
  return {
    typedIndex: 0,
    x: 300,
    width: 100,
    height: 38,
    baseSpeedNorm: 0.1,
    speedVariance: 1,
    kind: 'normal',
    spawnTime: partial.id,
    mistypeTimer: 0,
    ...partial,
  };
}

function makeBoss(partial?: Partial<BossEntity>): BossEntity {
  return {
    id: 99,
    name: 'TEST-BOSS',
    wave: 1,
    words: ['matrix', 'cyber'],
    currentWordIndex: 0,
    typedIndex: 0,
    maxHp: 200,
    currentHp: 200,
    displayHp: 200,
    x: 500,
    y: 250,
    width: 320,
    height: 112,
    baseSpeedNorm: 0.04,
    stunTimer: 0,
    hitFlashTimer: 0,
    mistypeTimer: 0,
    recoilOffsetY: 0,
    wordSwitchFlash: 0,
    ...partial,
  };
}

describe('Default Word Bank', () => {
  it('contains >= 800 unique clean lowercase English words with zero cross-tier duplicates', () => {
    expect(ALL_DEFAULT_WORDS.length).toBeGreaterThanOrEqual(800);
    const seen = new Set<string>();
    for (const word of ALL_DEFAULT_WORDS) {
      expect(word).toMatch(/^[a-z]+$/);
      expect(word).toBe(word.toLowerCase());
      expect(seen.has(word)).toBe(false);
      seen.add(word);
    }
    expect(DEFAULT_WORD_TIERS.short.length).toBeGreaterThan(150);
    expect(DEFAULT_WORD_TIERS.medium.length).toBeGreaterThan(200);
    expect(DEFAULT_WORD_TIERS.long.length).toBeGreaterThan(150);
    expect(DEFAULT_WORD_TIERS.elite.length).toBeGreaterThan(100);
  });

  it('provides a non-empty Vietnamese meaning for 100% of default words (>= 2300 words)', () => {
    expect(ALL_DEFAULT_WORDS.length).toBeGreaterThanOrEqual(2300);
    for (const word of ALL_DEFAULT_WORDS) {
      const meaning = DEFAULT_WORD_MEANINGS[word];
      expect(typeof meaning, `Missing meaning for "${word}"`).toBe('string');
      expect(meaning.trim().length, `Empty meaning for "${word}"`).toBeGreaterThan(0);
    }
  });
});

describe('WordlistService & Parser', () => {
  it('parses newline, comma, semicolon, tab, and space delimiters and filters junk safely', () => {
    const raw = '  Cyber,  NEURAL;\tquantum\nmatrix!! @@@ ### 1234567890123456789012345 cyber  ';
    const res = parseCustomWordlist(raw);
    expect(res.words).toEqual(['cyber', 'neural', 'quantum', 'matrix']);
    expect(res.duplicateCount).toBe(1);
    expect(res.rejectedCount).toBeGreaterThanOrEqual(2);
  });

  it('handles empty or garbage-only input safely and falls back to default in custom_only mode', () => {
    const parsed = parseCustomWordlist('   \n , ; !@# $$$   ');
    expect(parsed.words).toEqual([]);

    const service = new WordlistService({
      mode: 'custom_only',
      rawText: '!!!',
      words: [],
      updatedAt: 0,
    });
    expect(service.getEffectiveMode()).toBe('default');
    const picked = service.pickWord('short', new Map());
    expect(picked.length).toBeGreaterThan(0);
  });

  it('handles tiny 2-word custom list without infinite loops and uses only custom words', () => {
    const service = new WordlistService({
      mode: 'custom_only',
      rawText: 'alpha beta',
      words: ['alpha', 'beta'],
      updatedAt: 1,
    });
    for (let i = 0; i < 20; i++) {
      const w = service.pickWord('elite', new Map());
      expect(['alpha', 'beta']).toContain(w);
    }
    const bossChain = service.pickBossWordChain(3, 'normal', 1);
    expect(bossChain.length).toBe(3);
    for (const bw of bossChain) {
      expect(['alpha', 'beta']).toContain(bw);
    }
  });

  it('mixes custom and default words in mixed mode', () => {
    const customWords = ['xyzalpha', 'xyzbeta', 'xyzgamma'];
    const service = new WordlistService(
      {
        mode: 'mixed',
        rawText: customWords.join('\n'),
        words: customWords,
        updatedAt: 1,
      },
      () => 0.2, // < 0.45 picks custom
    );
    expect(customWords).toContain(service.pickWord('medium', new Map()));

    const serviceDefault = new WordlistService(
      {
        mode: 'mixed',
        rawText: customWords.join('\n'),
        words: customWords,
        updatedAt: 1,
      },
      () => 0.9, // >= 0.45 picks default
    );
    expect(customWords).not.toContain(serviceDefault.pickWord('medium', new Map()));
  });

  it('parses Vietnamese meanings in multiple formats while preserving hyphenated words and plain lists', () => {
    const raw = [
      'cyber : không gian mạng',
      'quantum - lượng tử',
      'matrix = ma trận',
      'firewall | tường lửa',
      'neural\tthần kinh nhân tạo',
      'protocol (giao thức)',
      'sci-fi - khoa học viễn tưởng',
      'cyber-net',
      'alpha, beta; gamma',
    ].join('\n');

    const res = parseCustomWordlist(raw);
    expect(res.words).toEqual([
      'cyber',
      'quantum',
      'matrix',
      'firewall',
      'neural',
      'protocol',
      'sci-fi',
      'cyber-net',
      'alpha',
      'beta',
      'gamma',
    ]);
    expect(res.meanings).toEqual({
      cyber: 'không gian mạng',
      quantum: 'lượng tử',
      matrix: 'ma trận',
      firewall: 'tường lửa',
      neural: 'thần kinh nhân tạo',
      protocol: 'giao thức',
      'sci-fi': 'khoa học viễn tưởng',
    });
    expect(res.rejectedCount).toBe(0);
  });

  it('resolves custom meanings with priority over defaults and falls back cleanly', () => {
    const service = new WordlistService({
      mode: 'custom_only',
      rawText: 'acid : axit tùy chỉnh\nneon\nmyword',
      words: ['acid', 'neon', 'myword'],
      meanings: { acid: 'axit tùy chỉnh' },
      updatedAt: 1,
    });
    expect(service.getMeaning('acid')).toBe('axit tùy chỉnh');
    expect(service.getMeaning('NEON')).toBe(DEFAULT_WORD_MEANINGS.neon);
    expect(service.getMeaning('myword')).toBe('');
  });
});

describe('TypingController', () => {
  it('auto-locks the matching target closest to the bottom across normal, power-up, and Boss', () => {
    const tc = new TypingController();
    const wTop = makeWord({ id: 1, text: 'laser', y: 120 });
    const wLowPowerUp = makeWord({ id: 2, text: 'light', y: 420, kind: 'powerup', powerUpType: 'freeze' });
    const boss = makeBoss({ words: ['lumen'], y: 260 });

    const r1 = tc.processKey('L', [wTop, wLowPowerUp], boss);
    expect(r1.type).toBe('hit');
    if (r1.type === 'hit') {
      expect(r1.justLocked).toBe(true);
      expect(r1.target.kind).toBe('word');
      if (r1.target.kind === 'word') expect(r1.target.word.id).toBe(2);
    }
  });

  it('locks Boss if its current word starts with key and bottom edge is closest to Danger Line', () => {
    const tc = new TypingController();
    const w = makeWord({ id: 1, text: 'matrix', y: 160 });
    const boss = makeBoss({ words: ['mirror'], y: 310 }); // bottom edge = 366 > 179
    const r = tc.processKey('m', [w], boss);
    expect(r.type).toBe('hit');
    if (r.type === 'hit') {
      expect(r.target.kind).toBe('boss');
    }
  });

  it('forgiving mistype preserves typedIndex and lock while setting mistypeTimer', () => {
    const tc = new TypingController();
    const w = makeWord({ id: 1, text: 'neon', y: 200 });
    tc.processKey('n', [w], null);
    tc.processKey('e', [w], null);
    expect(w.typedIndex).toBe(2);

    const miss = tc.processKey('x', [w], null);
    expect(miss.type).toBe('mistype');
    expect(w.typedIndex).toBe(2);
    expect(w.mistypeTimer).toBeGreaterThan(0);
    expect(tc.getLockedTarget()).toEqual({ kind: 'word', id: 1 });

    // Continue seamlessly
    expect(tc.processKey('o', [w], null).type).toBe('hit');
    expect(tc.processKey('n', [w], null).type).toBe('complete');
    expect(tc.getLockedTarget()).toBeNull();
  });

  it('Tab and Esc unlock target without resetting score combo; Esc unlocked requests Pause', () => {
    const tc = new TypingController();
    const score = new ScoreTracker('normal', 0);
    const w = makeWord({ id: 1, text: 'pulse', y: 240 });

    tc.processKey('p', [w], null);
    score.recordCorrectChar();
    expect(score.getCombo()).toBe(1);

    const unlockEsc = tc.processKey('Escape', [w], null);
    expect(unlockEsc.type).toBe('unlock');
    expect(w.typedIndex).toBe(0);
    expect(tc.getLockedTarget()).toBeNull();
    expect(score.getCombo()).toBe(1); // Combo preserved!

    const pauseEsc = tc.processKey('Escape', [w], null);
    expect(pauseEsc.type).toBe('request_pause');

    // Tab unlocks too
    tc.processKey('p', [w], null);
    expect(tc.processKey('Tab', [w], null).type).toBe('unlock');
    expect(w.typedIndex).toBe(0);
  });

  it('completes a 1-character custom word immediately on the first keystroke', () => {
    const tc = new TypingController();
    const w = makeWord({ id: 7, text: 'a', y: 200 });
    const res = tc.processKey('A', [w], null);
    expect(res.type).toBe('complete');
    expect(tc.getLockedTarget()).toBeNull();
  });
});

describe('ScoreTracker & Balance Formulas', () => {
  it('computes combo multipliers and wave quotas matching plan', () => {
    expect(getComboMultiplier(0)).toBe(1.0);
    expect(getComboMultiplier(9)).toBe(1.0);
    expect(getComboMultiplier(10)).toBe(1.5);
    expect(getComboMultiplier(25)).toBe(2.0);
    expect(getComboMultiplier(50)).toBe(2.5);
    expect(getComboMultiplier(80)).toBe(3.0);
    expect(getComboMultiplier(120)).toBe(4.0);

    expect(getWaveQuota(1)).toBe(12);
    expect(getWaveQuota(2)).toBe(16);
    expect(getWaveQuota(10)).toBe(36);
  });

  it('applies Overheal bonus correctly when already at full or near-full HP', () => {
    const st = new ScoreTracker('normal', 0);
    const fullHeal = st.applyHeal(DIFFICULTY_CONFIGS.normal.healAmount);
    expect(fullHeal.healedHp).toBe(0);
    expect(fullHeal.excessHp).toBe(25);
    expect(fullHeal.overhealBonus).toBe(calcOverhealBonus(25, 25, 1.5));
    expect(fullHeal.overhealBonus).toBe(450);

    st.applyDamage(10); // 90/100
    const partial = st.applyHeal(25);
    expect(partial.healedHp).toBe(10);
    expect(partial.excessHp).toBe(15);
    expect(st.getHp()).toBe(100);
  });

  it('EMP deals 25% of Boss Max HP clamped so >= 10% remains', () => {
    expect(calcEmpBossDamage(400, 400)).toBe(100); // 400 -> 300
    expect(calcEmpBossDamage(120, 400)).toBe(80); // clamped at 40 (10%)
    expect(calcEmpBossDamage(40, 400)).toBe(0); // already at floor
    expect(calcEmpBossDamage(20, 400)).toBe(0); // never kills Boss solo
  });

  it('WPM depends strictly on active play time (excluding pause)', () => {
    const st = new ScoreTracker('easy', 0);
    st.addActiveTime(30); // 0.5 minute active
    for (let i = 0; i < 150; i++) st.recordCorrectChar(); // 30 words in 0.5 min = 60 WPM
    expect(st.getWpm()).toBe(60);
    // Pause passes no time to addActiveTime -> WPM stays 60
    expect(st.getWpm()).toBe(60);
  });

  it('configures beginner difficulty strictly slower and easier than easy', () => {
    const beginner = DIFFICULTY_CONFIGS.beginner;
    const easy = DIFFICULTY_CONFIGS.easy;
    expect(beginner.maxHp).toBeGreaterThan(easy.maxHp);
    expect(beginner.normalDamage).toBeLessThan(easy.normalDamage);
    expect(beginner.bossDamage).toBeLessThan(easy.bossDamage);
    expect(getFallTimeSec('beginner', 1)).toBeGreaterThan(getFallTimeSec('easy', 1));
    expect(getSpawnIntervalSec('beginner', 1)).toBeGreaterThan(getSpawnIntervalSec('easy', 1));
    expect(getBossWordCount('beginner', 1)).toBeLessThan(getBossWordCount('easy', 1));
    expect(getTierWeights('beginner', 1).short).toBeGreaterThan(getTierWeights('easy', 1).short);

    const ws = new WordlistService();
    const chain = ws.pickBossWordChain(2, 'beginner', 1);
    expect(chain.length).toBe(2);
    for (const w of chain) {
      expect(w.length).toBeLessThanOrEqual(4);
    }
  });
});

describe('WaveManager Power-up & Boss Rules', () => {
  it('expires Power-up harmlessly at Danger Line while reporting normal word breach', () => {
    const ws = new WordlistService();
    const wm = new WaveManager(ws);
    wm.reset('normal', 1024, 600);
    const dangerY = wm.getDangerLineY();

    wm.activeWords = [
      makeWord({ id: 1, text: 'healme', y: dangerY - 1, kind: 'powerup', powerUpType: 'heal' }),
      makeWord({ id: 2, text: 'danger', y: dangerY - 1, kind: 'normal' }),
    ];

    const ev = wm.update(0.1, 'PLAYING', 1, false, 1);
    expect(ev.expiredPowerUps.map((w) => w.id)).toEqual([1]);
    expect(ev.breachedWords.map((w) => w.id)).toEqual([2]);
  });

  it('Boss EMP damage shortens fight consistently without solo-killing Boss', () => {
    const ws = new WordlistService();
    const wm = new WaveManager(ws);
    wm.reset('normal', 1024, 600);
    wm.activeBoss = makeBoss({ words: ['one', 'two', 'three', 'four'], maxHp: 400, currentHp: 400 });

    const empDmg = calcEmpBossDamage(400, 400);
    wm.applyBossEmpDamage(empDmg); // 300 left
    expect(wm.activeBoss.currentHp).toBe(300);
    expect(wm.activeBoss.stunTimer).toBeGreaterThan(0);

    // 3 word hits of 100 each defeat Boss cleanly
    expect(wm.applyBossWordHit().defeated).toBe(false); // 200 left
    expect(wm.applyBossWordHit().defeated).toBe(false); // 100 left
    expect(wm.applyBossWordHit().defeated).toBe(true); // 0 left -> defeated!
  });

  it('attaches Vietnamese meanings to spawned normal words, power-ups, and Boss words', () => {
    const ws = new WordlistService({
      mode: 'custom_only',
      rawText: 'cyber : không gian mạng',
      words: ['cyber'],
      meanings: { cyber: 'không gian mạng' },
      updatedAt: 1,
    });
    const wm = new WaveManager(ws);
    wm.reset('normal', 1024, 600);
    wm.update(2.0, 'PLAYING', 1, false, 1);
    expect(wm.activeWords.length).toBeGreaterThan(0);
    expect(wm.activeWords[0].meaning).toBe('không gian mạng');

    const bossEvents = wm.update(2.5, 'BOSS_WARNING', 1, false, 1);
    expect(bossEvents.bossSpawned).toBeDefined();
    expect(bossEvents.bossSpawned!.wordMeanings!.every((m) => m === 'không gian mạng')).toBe(true);
  });
});

describe('StorageService', () => {
  it('persists High Scores independently per difficulty without overwriting others', () => {
    const storage = createMemoryStorage();
    const service = new StorageService(storage);

    service.saveHighScore('beginner', 800);
    service.saveHighScore('easy', 1200);
    service.saveHighScore('normal', 3400);
    service.saveHighScore('hard', 5600);
    service.saveHighScore('normal', 2000); // lower score must NOT overwrite

    const loaded = service.loadHighScores();
    expect(loaded).toEqual({
      beginner: 800,
      easy: 1200,
      normal: 3400,
      hard: 5600,
    });

    // Backward-compatibility with legacy saved high scores missing `beginner`
    storage.setItem(
      'tt_word_rain_highscores_v1',
      JSON.stringify({ easy: 500, normal: 900, hard: 1500 }),
    );
    expect(service.loadHighScores()).toEqual({
      beginner: 0,
      easy: 500,
      normal: 900,
      hard: 1500,
    });
  });

  it('persists custom wordlist and resets cleanly', () => {
    const storage = createMemoryStorage();
    const service = new StorageService(storage);
    service.saveCustomWordlist({
      mode: 'custom_only',
      rawText: 'neon : đèn neon\ncyber : mạng ảo',
      words: ['neon', 'cyber'],
      meanings: { neon: 'đèn neon', cyber: 'mạng ảo' },
      updatedAt: 123,
    });
    expect(service.loadCustomWordlist().words).toEqual(['neon', 'cyber']);
    expect(service.loadCustomWordlist().mode).toBe('custom_only');
    expect(service.loadCustomWordlist().meanings).toEqual({
      neon: 'đèn neon',
      cyber: 'mạng ảo',
    });

    service.resetCustomWordlist();
    expect(service.loadCustomWordlist().words).toEqual([]);
    expect(service.loadCustomWordlist().meanings).toEqual({});
    expect(service.loadCustomWordlist().mode).toBe('default');

    // Backward-compatibility with legacy saved wordlist missing `meanings`
    storage.setItem(
      'tt_word_rain_wordlist_v1',
      JSON.stringify({ mode: 'mixed', rawText: 'old', words: ['old'], updatedAt: 5 }),
    );
    const legacy = service.loadCustomWordlist();
    expect(legacy.words).toEqual(['old']);
    expect(legacy.meanings).toEqual({});
  });
});
