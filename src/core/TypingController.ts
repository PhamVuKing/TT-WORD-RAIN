import { MISTYPE_SHAKE_SEC } from '../config/balance';
import type { BossEntity, LockedTarget, WordEntity } from '../types/game';

const PRINTABLE_CHAR_REGEX = /^[a-zA-Z0-9'-]$/;

export type TypingActionResult =
  | { type: 'ignored' }
  | { type: 'request_pause' }
  | { type: 'unlock'; target: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity } }
  | { type: 'miss_no_target'; char: string }
  | {
      type: 'mistype';
      target: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity };
      char: string;
      expected: string;
    }
  | {
      type: 'hit';
      target: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity };
      char: string;
      charIndex: number;
      justLocked: boolean;
    }
  | {
      type: 'complete';
      target: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity };
      wordText: string;
      char: string;
      charIndex: number;
      justLocked: boolean;
    };

export class TypingController {
  private lockedTarget: LockedTarget = null;

  getLockedTarget(): LockedTarget {
    return this.lockedTarget ? { ...this.lockedTarget } : null;
  }

  reset(): void {
    this.lockedTarget = null;
  }

  clearLockIfMatches(kind: 'word' | 'boss', id: number): void {
    if (this.lockedTarget && this.lockedTarget.kind === kind && this.lockedTarget.id === id) {
      this.lockedTarget = null;
    }
  }

  processKey(
    key: string,
    words: readonly WordEntity[],
    boss: BossEntity | null,
  ): TypingActionResult {
    // 1. Always-unlock keys (Combo is preserved!)
    if (key === 'Tab' || key === 'Backspace') {
      return this.unlockCurrent(words, boss);
    }

    // 2. Context-aware Escape: unlock if locked, else request Pause
    if (key === 'Escape') {
      if (this.lockedTarget) {
        return this.unlockCurrent(words, boss);
      }
      return { type: 'request_pause' };
    }

    // 3. Only accept single valid typing characters
    if (!PRINTABLE_CHAR_REGEX.test(key)) {
      return { type: 'ignored' };
    }

    const ch = key.toLowerCase();
    return this.handleCharInput(ch, words, boss, false);
  }

  private unlockCurrent(
    words: readonly WordEntity[],
    boss: BossEntity | null,
  ): TypingActionResult {
    if (!this.lockedTarget) {
      return { type: 'ignored' };
    }

    const resolved = this.resolveTarget(this.lockedTarget, words, boss);
    this.lockedTarget = null;

    if (!resolved) {
      return { type: 'ignored' };
    }

    if (resolved.kind === 'word') {
      resolved.word.typedIndex = 0;
    } else {
      resolved.boss.typedIndex = 0;
    }

    return { type: 'unlock', target: resolved };
  }

  private handleCharInput(
    ch: string,
    words: readonly WordEntity[],
    boss: BossEntity | null,
    isRetryAfterStaleLock: boolean,
  ): TypingActionResult {
    if (!this.lockedTarget) {
      const candidate = this.findClosestMatchingTarget(ch, words, boss);
      if (!candidate) {
        return { type: 'miss_no_target', char: ch };
      }

      if (candidate.kind === 'word') {
        const word = candidate.word;
        word.typedIndex = 1;
        if (word.text.length <= 1) {
          this.lockedTarget = null;
          return {
            type: 'complete',
            target: candidate,
            wordText: word.text,
            char: ch,
            charIndex: 0,
            justLocked: true,
          };
        }
        this.lockedTarget = { kind: 'word', id: word.id };
        return {
          type: 'hit',
          target: candidate,
          char: ch,
          charIndex: 0,
          justLocked: true,
        };
      }

      // Boss candidate
      const activeBoss = candidate.boss;
      const bossWord = activeBoss.words[activeBoss.currentWordIndex];
      activeBoss.typedIndex = 1;
      if (bossWord.length <= 1) {
        this.lockedTarget = null;
        return {
          type: 'complete',
          target: candidate,
          wordText: bossWord,
          char: ch,
          charIndex: 0,
          justLocked: true,
        };
      }
      this.lockedTarget = { kind: 'boss', id: activeBoss.id };
      return {
        type: 'hit',
        target: candidate,
        char: ch,
        charIndex: 0,
        justLocked: true,
      };
    }

    // Already locked on a target
    const resolved = this.resolveTarget(this.lockedTarget, words, boss);
    if (!resolved) {
      this.lockedTarget = null;
      if (!isRetryAfterStaleLock) {
        return this.handleCharInput(ch, words, boss, true);
      }
      return { type: 'miss_no_target', char: ch };
    }

    const wordText =
      resolved.kind === 'word'
        ? resolved.word.text
        : resolved.boss.words[resolved.boss.currentWordIndex] ?? '';
    const typedIndex =
      resolved.kind === 'word' ? resolved.word.typedIndex : resolved.boss.typedIndex;

    if (!wordText || typedIndex >= wordText.length) {
      this.lockedTarget = null;
      if (!isRetryAfterStaleLock) {
        return this.handleCharInput(ch, words, boss, true);
      }
      return { type: 'miss_no_target', char: ch };
    }

    const expected = wordText[typedIndex].toLowerCase();
    if (ch !== expected) {
      // Forgiving mistype: preserve typedIndex and lock!
      if (resolved.kind === 'word') {
        resolved.word.mistypeTimer = MISTYPE_SHAKE_SEC;
      } else {
        resolved.boss.mistypeTimer = MISTYPE_SHAKE_SEC;
      }
      return { type: 'mistype', target: resolved, char: ch, expected };
    }

    const charIndex = typedIndex;
    const nextIndex = typedIndex + 1;
    if (resolved.kind === 'word') {
      resolved.word.typedIndex = nextIndex;
    } else {
      resolved.boss.typedIndex = nextIndex;
    }

    if (nextIndex >= wordText.length) {
      this.lockedTarget = null;
      return {
        type: 'complete',
        target: resolved,
        wordText,
        char: ch,
        charIndex,
        justLocked: false,
      };
    }

    return {
      type: 'hit',
      target: resolved,
      char: ch,
      charIndex,
      justLocked: false,
    };
  }

  private resolveTarget(
    lock: NonNullable<LockedTarget>,
    words: readonly WordEntity[],
    boss: BossEntity | null,
  ): { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity } | null {
    if (lock.kind === 'word') {
      const found = words.find((w) => w.id === lock.id);
      return found ? { kind: 'word', word: found } : null;
    }
    if (boss && boss.id === lock.id && boss.currentWordIndex < boss.words.length) {
      return { kind: 'boss', boss };
    }
    return null;
  }

  private findClosestMatchingTarget(
    ch: string,
    words: readonly WordEntity[],
    boss: BossEntity | null,
  ): { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity } | null {
    let best: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: BossEntity } | null = null;
    let bestBottomY = -Infinity;
    let bestTiePriority = -1;
    let bestSpawnTime = Infinity;

    for (const word of words) {
      if (!word.text || word.text[0].toLowerCase() !== ch) continue;
      const bottomEdgeY = word.y + word.height / 2;
      if (
        bottomEdgeY > bestBottomY + 0.5 ||
        (Math.abs(bottomEdgeY - bestBottomY) <= 0.5 && word.spawnTime < bestSpawnTime)
      ) {
        best = { kind: 'word', word };
        bestBottomY = bottomEdgeY;
        bestTiePriority = 0;
        bestSpawnTime = word.spawnTime;
      }
    }

    if (boss && boss.currentWordIndex < boss.words.length) {
      const bossWord = boss.words[boss.currentWordIndex];
      if (bossWord && bossWord[0].toLowerCase() === ch) {
        const bossBottomY = boss.y + boss.height / 2;
        if (
          bossBottomY > bestBottomY + 0.5 ||
          (Math.abs(bossBottomY - bestBottomY) <= 0.5 && bestTiePriority <= 0)
        ) {
          best = { kind: 'boss', boss };
        }
      }
    }

    return best;
  }
}
