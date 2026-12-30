import { CyberAudioEngine } from '../audio/CyberAudioEngine';
import {
  DIFFICULTY_CONFIGS,
  MAX_DT_SEC,
  calcEmpBossDamage,
  getFreezeSpeedMultiplier,
} from '../config/balance';
import { CanvasRenderer } from '../rendering/CanvasRenderer';
import { POWERUP_STYLES } from '../rendering/EntityRenderer';
import { StorageService } from '../services/StorageService';
import { WordlistService } from '../services/WordlistService';
import type {
  ActiveGamePhase,
  AudioSettings,
  CustomWordlistData,
  Difficulty,
  GamePhase,
  HighScoresMap,
  HudSnapshot,
  PauseReason,
  WordEntity,
} from '../types/game';
import { ScoreTracker } from './ScoreTracker';
import { TypingController } from './TypingController';
import { WaveManager } from './WaveManager';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onHighScoresChange: (scores: HighScoresMap) => void;
  onGameOver: (snapshot: HudSnapshot) => void;
}

export class GameEngine {
  readonly storage: StorageService;
  readonly wordlist: WordlistService;
  readonly audio: CyberAudioEngine;
  readonly renderer: CanvasRenderer;
  readonly typing = new TypingController();
  readonly waves: WaveManager;
  readonly score: ScoreTracker;

  private readonly callbacks: EngineCallbacks;
  private phase: GamePhase = 'START';
  private phaseBeforePause: ActiveGamePhase = 'PLAYING';
  private pauseReason: PauseReason = 'manual';
  private selectedDifficulty: Difficulty = 'normal';
  private highScores: HighScoresMap;

  private freezeRemaining = 0;
  private freezeDuration = 0;
  private modalOpen = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudAccumulator = 0;

  private readonly boundKeyDown: (e: KeyboardEvent) => void;
  private readonly boundVisibilityChange: () => void;
  private readonly boundBlur: () => void;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.storage = new StorageService();
    this.highScores = this.storage.loadHighScores();
    this.wordlist = new WordlistService(this.storage.loadCustomWordlist());
    this.audio = new CyberAudioEngine(this.storage.loadAudioSettings());
    this.renderer = new CanvasRenderer(canvas);
    this.score = new ScoreTracker(this.selectedDifficulty, this.highScores[this.selectedDifficulty]);
    this.waves = new WaveManager(this.wordlist, (text, isPowerUp, meaning) =>
      this.renderer.measureWord(text, isPowerUp, meaning),
    );

    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundVisibilityChange = () => this.handleVisibilityChange();
    this.boundBlur = () => this.handleWindowBlur();

    window.addEventListener('keydown', this.boundKeyDown);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
    window.addEventListener('blur', this.boundBlur);

    this.resize(canvas.clientWidth || 1024, canvas.clientHeight || 640);
    this.audio.setMusicState('menu');
    this.emitHud();
    this.callbacks.onHighScoresChange({ ...this.highScores });
    this.startLoop();
  }

  getPhase(): GamePhase {
    return this.phase;
  }

  getDifficulty(): Difficulty {
    return this.selectedDifficulty;
  }

  getHighScores(): HighScoresMap {
    return { ...this.highScores };
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
  }

  setDifficulty(diff: Difficulty): void {
    this.selectedDifficulty = diff;
    if (this.phase === 'START') {
      this.score.reset(diff, this.highScores[diff]);
      this.emitHud();
    }
  }

  resize(width: number, height: number): void {
    this.renderer.resize(width, height);
    const size = this.renderer.getSize();
    this.waves.setArenaSize(size.width, size.height);
  }

  startGame(difficulty?: Difficulty): void {
    this.audio.unlock();
    if (difficulty) {
      this.selectedDifficulty = difficulty;
    }

    const size = this.renderer.getSize();
    this.highScores = this.storage.loadHighScores();
    this.score.reset(this.selectedDifficulty, this.highScores[this.selectedDifficulty]);
    this.typing.reset();
    this.waves.reset(this.selectedDifficulty, size.width, size.height);
    this.renderer.resetEffects();

    this.freezeRemaining = 0;
    this.freezeDuration = 0;
    this.phase = 'PLAYING';
    this.phaseBeforePause = 'PLAYING';
    this.pauseReason = 'manual';
    this.audio.setMusicState('normal');
    this.emitHud();
  }

  pauseGame(reason: PauseReason = 'manual'): void {
    if (!this.isActivePhase(this.phase)) return;
    this.phaseBeforePause = this.phase;
    this.pauseReason = reason;
    this.phase = 'PAUSED';
    this.audio.setMusicState('paused');
    this.emitHud();
  }

  resumeGame(): void {
    if (this.phase !== 'PAUSED') return;
    this.audio.unlock();
    this.phase = this.phaseBeforePause;
    this.syncMusicState();
    this.lastTimestamp = performance.now();
    this.emitHud();
  }

  togglePause(): void {
    if (this.phase === 'PAUSED') {
      this.resumeGame();
    } else if (this.isActivePhase(this.phase)) {
      this.pauseGame('manual');
    }
  }

  returnToStart(): void {
    this.typing.reset();
    const size = this.renderer.getSize();
    this.waves.reset(this.selectedDifficulty, size.width, size.height);
    this.renderer.resetEffects();
    this.freezeRemaining = 0;
    this.freezeDuration = 0;
    this.phase = 'START';
    this.score.reset(this.selectedDifficulty, this.highScores[this.selectedDifficulty]);
    this.audio.setMusicState('menu');
    this.emitHud();
  }

  saveCustomWordlist(data: CustomWordlistData): void {
    this.storage.saveCustomWordlist(data);
    this.wordlist.setCustomWordlist(data);
    this.emitHud();
  }

  resetCustomWordlist(): CustomWordlistData {
    const clean = this.storage.resetCustomWordlist();
    this.wordlist.setCustomWordlist(clean);
    this.emitHud();
    return clean;
  }

  toggleMasterMute(): AudioSettings {
    this.audio.unlock();
    const updated = this.audio.toggleMasterMute();
    this.storage.saveAudioSettings(updated);
    this.emitHud();
    return updated;
  }

  toggleBgmMute(): AudioSettings {
    this.audio.unlock();
    const updated = this.audio.toggleBgmMute();
    this.storage.saveAudioSettings(updated);
    this.emitHud();
    return updated;
  }

  toggleSfxMute(): AudioSettings {
    this.audio.unlock();
    const updated = this.audio.toggleSfxMute();
    this.storage.saveAudioSettings(updated);
    this.emitHud();
    return updated;
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.boundKeyDown);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    window.removeEventListener('blur', this.boundBlur);
    this.audio.dispose();
  }

  private isActivePhase(phase: GamePhase): phase is ActiveGamePhase {
    return (
      phase === 'PLAYING' ||
      phase === 'BOSS_WARNING' ||
      phase === 'BOSS_FIGHT' ||
      phase === 'WAVE_CLEAR'
    );
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(MAX_DT_SEC, Math.max(0, rawDt));

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    const dangerY = this.waves.getDangerLineY();
    const isBossFight = this.phase === 'BOSS_FIGHT' || this.phase === 'BOSS_WARNING';

    if (this.phase === 'START' || this.phase === 'GAME_OVER') {
      this.renderer.update(dt, 1, false, null, dangerY);
      return;
    }

    if (this.phase === 'PAUSED') {
      // Completely freeze gameplay, words, freeze timer, and WPM clock!
      return;
    }

    // Active play clock for accurate WPM (only during typable combat phases)
    if (this.phase === 'PLAYING' || this.phase === 'BOSS_FIGHT') {
      this.score.addActiveTime(dt);
    }

    // Update Freeze timer
    if (this.freezeRemaining > 0) {
      this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);
      if (this.freezeRemaining === 0) {
        this.freezeDuration = 0;
        this.syncMusicState();
      }
    }

    const freezeFactor = getFreezeSpeedMultiplier(this.freezeRemaining);
    const isFrozen = this.freezeRemaining > 0;

    // Advance waves, falling words, Boss, and phase transitions
    const events = this.waves.update(
      dt,
      this.phase,
      freezeFactor,
      isFrozen,
      this.score.getHpRatio(),
    );

    // Handle breached normal words
    for (const breached of events.breachedWords) {
      this.typing.clearLockIfMatches('word', breached.id);
      const dmg = DIFFICULTY_CONFIGS[this.selectedDifficulty].normalDamage;
      this.renderer.vfx.spawnWordExplosion(breached.x, dangerY, '#ff2a6d', 16);
      this.renderer.vfx.spawnFloatingText(breached.x, dangerY - 18, `-${dmg} HP`, '#ff2a6d', 17);
      if (this.applyPlayerDamage(dmg, 0.55, 0.65)) {
        return;
      }
    }

    // Power-ups expire harmlessly if they reach the Danger Line
    for (const expired of events.expiredPowerUps) {
      this.typing.clearLockIfMatches('word', expired.id);
      const col = expired.powerUpType ? POWERUP_STYLES[expired.powerUpType].accent : '#00e5ff';
      this.renderer.vfx.spawnWordExplosion(expired.x, dangerY, col, 12);
    }

    // Handle Boss breach (heavy HP damage, NOT instant Game Over unless HP hits 0!)
    if (events.bossBreached) {
      this.typing.clearLockIfMatches('boss', events.bossBreached.id);
      const dmg = DIFFICULTY_CONFIGS[this.selectedDifficulty].bossDamage;
      this.renderer.vfx.spawnBossExplosion(events.bossBreached.x, dangerY - 10);
      this.renderer.vfx.spawnFloatingText(
        events.bossBreached.x,
        dangerY - 40,
        `BOSS IMPACT -${dmg} HP`,
        '#ff2a6d',
        21,
        1.4,
      );
      if (this.applyPlayerDamage(dmg, 0.95, 1.0)) {
        return;
      }
    }

    // Apply phase transitions if player is still alive
    if (events.nextPhase) {
      this.phase = events.nextPhase;
      if (events.bossWarningStarted) {
        this.audio.playBossWarning();
        this.renderer.addTrauma(0.45);
        this.renderer.triggerRedFlash(0.6);
      }
      if (events.waveStarted) {
        const size = this.renderer.getSize();
        this.renderer.vfx.spawnFloatingText(
          size.width * 0.5,
          size.height * 0.34,
          `WAVE ${events.waveStarted}`,
          '#00f5d4',
          28,
          1.2,
        );
      }
      this.syncMusicState();
    }

    // Aim turret toward currently locked target
    let turretTarget: { x: number; y: number } | null = null;
    const lock = this.typing.getLockedTarget();
    if (lock?.kind === 'word') {
      const w = this.waves.activeWords.find((e) => e.id === lock.id);
      if (w) turretTarget = { x: w.x, y: w.y };
    } else if (lock?.kind === 'boss' && this.waves.activeBoss) {
      turretTarget = { x: this.waves.activeBoss.x, y: this.waves.activeBoss.y + 20 };
    }

    this.renderer.update(dt, freezeFactor, isBossFight, turretTarget, dangerY);

    // Throttled HUD emission (~20Hz) to keep DOM crisp with zero layout thrashing
    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.05) {
      this.hudAccumulator = 0;
      this.emitHud();
    }
  }

  private render(): void {
    this.renderer.render({
      phase: this.phase,
      wave: this.waves.wave,
      waveClearReason: this.waves.waveClearReason,
      phaseTimer: this.waves.phaseTimer,
      words: this.waves.activeWords,
      boss: this.waves.activeBoss,
      lockedTarget: this.typing.getLockedTarget(),
      dangerLineY: this.waves.getDangerLineY(),
      freezeRemaining: this.freezeRemaining,
      freezeDuration: this.freezeDuration,
    });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const activeEl = document.activeElement;
    const isTypingInForm =
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement ||
      (activeEl instanceof HTMLElement && activeEl.isContentEditable);

    // Allow Alt+M / Alt+P shortcuts when not typing in form fields
    if (e.altKey && !e.ctrlKey && !e.metaKey && !isTypingInForm) {
      const k = e.key.toLowerCase();
      if (k === 'm') {
        e.preventDefault();
        this.toggleMasterMute();
        return;
      }
      if (k === 'p') {
        e.preventDefault();
        this.togglePause();
        return;
      }
    }

    if (isTypingInForm || this.modalOpen) return;

    if (this.phase === 'START') {
      if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (this.phase === 'GAME_OVER') {
      return;
    }

    if (this.phase === 'PAUSED') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.resumeGame();
      }
      return;
    }

    // Active combat phases: never steal Ctrl/Meta/Alt shortcuts (e.g. Ctrl+R / Ctrl+Shift+I)
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Prevent browser defaults during gameplay (Tab focus shift, Backspace nav, Space scroll, '/' quick find)
    if (
      e.key === 'Tab' ||
      e.key === 'Backspace' ||
      e.key === ' ' ||
      e.key === '/' ||
      e.key === "'" ||
      e.key === 'Escape'
    ) {
      e.preventDefault();
    }

    this.audio.unlock();

    // Only lock/type during active combat (PLAYING / BOSS_FIGHT / BOSS_WARNING / WAVE_CLEAR when words exist)
    if (e.repeat && e.key !== 'Escape' && e.key !== 'Tab' && e.key !== 'Backspace') {
      return;
    }

    const result = this.typing.processKey(e.key, this.waves.activeWords, this.waves.activeBoss);

    switch (result.type) {
      case 'request_pause':
        this.pauseGame('manual');
        return;

      case 'unlock':
        this.audio.playUnlock();
        this.emitHud();
        return;

      case 'miss_no_target':
        this.score.recordMistype();
        this.audio.playMistype();
        this.emitHud();
        return;

      case 'mistype': {
        this.score.recordMistype();
        this.audio.playMistype();
        const x = result.target.kind === 'word' ? result.target.word.x : result.target.boss.x;
        const y = result.target.kind === 'word' ? result.target.word.y : result.target.boss.y;
        this.renderer.vfx.spawnFloatingText(x, y - 24, 'MISS', '#ff4d6d', 12, 0.45);
        this.emitHud();
        return;
      }

      case 'hit': {
        this.score.recordCorrectChar();
        this.audio.playKeyHit(this.score.getCombo());
        this.fireLaserAtTarget(result.target, result.charIndex);
        this.emitHud();
        return;
      }

      case 'complete': {
        this.score.recordCorrectChar();
        this.fireLaserAtTarget(result.target, result.charIndex);
        this.handleWordCompleted(result.target, result.wordText);
        this.persistHighScoreIfNeeded();
        this.emitHud();
        return;
      }

      case 'ignored':
        return;
    }
  }

  private fireLaserAtTarget(
    target: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: import('../types/game').BossEntity },
    charIndex: number,
  ): void {
    const size = this.renderer.getSize();
    const dangerY = this.waves.getDangerLineY();
    const origin = this.renderer.vfx.getTurretOrigin(size.width, dangerY);

    if (target.kind === 'word') {
      const pos = this.renderer.entities.getWordCharPosition(target.word, charIndex);
      const color =
        target.word.kind === 'powerup' && target.word.powerUpType
          ? POWERUP_STYLES[target.word.powerUpType].accent
          : '#00f5d4';
      this.renderer.vfx.spawnLaser(origin.x, origin.y, pos.x, pos.y, color);
    } else {
      const pos = this.renderer.entities.getBossCharPosition(target.boss, charIndex);
      this.renderer.vfx.spawnLaser(origin.x, origin.y, pos.x, pos.y, '#00f5d4');
    }
  }

  private handleWordCompleted(
    target: { kind: 'word'; word: WordEntity } | { kind: 'boss'; boss: import('../types/game').BossEntity },
    wordText: string,
  ): void {
    if (target.kind === 'word') {
      const word = target.word;
      this.waves.removeWordById(word.id);

      const pts = this.score.awardWordComplete(word.text.length, this.waves.wave, false);
      const mult = this.score.getComboMultiplier();
      const burstColor =
        word.kind === 'powerup' && word.powerUpType
          ? POWERUP_STYLES[word.powerUpType].accent
          : '#00f5d4';

      this.renderer.vfx.spawnWordExplosion(word.x, word.y, burstColor, 26);
      this.renderer.vfx.spawnFloatingText(
        word.x,
        word.y - 6,
        mult > 1 ? `+${pts} ×${mult}` : `+${pts}`,
        burstColor,
        mult >= 2 ? 18 : 15,
      );

      if (word.kind === 'powerup' && word.powerUpType) {
        this.activatePowerUp(word.powerUpType, word.x, word.y);
      } else {
        this.audio.playWordComplete();
      }
      return;
    }

    // Boss word completed!
    const outcome = this.waves.applyBossWordHit();
    if (!outcome.boss) return;

    const pts = this.score.awardWordComplete(wordText.length, this.waves.wave, true);
    if (outcome.defeated) {
      const bounty = this.score.awardBossDefeat(this.waves.wave);
      this.audio.playBossDefeat();
      this.renderer.addTrauma(0.85);
      this.renderer.vfx.spawnBossExplosion(outcome.boss.x, outcome.boss.y);
      this.renderer.vfx.spawnFloatingText(
        outcome.boss.x,
        outcome.boss.y - 16,
        `BOSS DEFEATED! +${pts + bounty}`,
        '#00ff88',
        23,
        1.45,
      );

      // Clean sweep remaining normal words for a heroic wave-clear moment
      const leftovers = this.waves.clearAllNormalWords();
      for (const lw of leftovers) {
        this.typing.clearLockIfMatches('word', lw.id);
        this.renderer.vfx.spawnWordExplosion(lw.x, lw.y, '#00f5d4', 10);
      }

      this.phase = 'WAVE_CLEAR';
      this.syncMusicState();
    } else {
      this.audio.playBossHit();
      this.renderer.addTrauma(0.32);
      this.renderer.vfx.spawnWordExplosion(outcome.boss.x, outcome.boss.y + 18, '#ff2a6d', 22);
      this.renderer.vfx.spawnFloatingText(
        outcome.boss.x,
        outcome.boss.y - 26,
        `HIT! +${pts}`,
        '#ffb800',
        18,
      );
    }
  }

  private activatePowerUp(type: 'freeze' | 'emp' | 'heal', x: number, y: number): void {
    const cfg = DIFFICULTY_CONFIGS[this.selectedDifficulty];

    if (type === 'freeze') {
      this.freezeDuration = cfg.freezeDurationSec;
      this.freezeRemaining = cfg.freezeDurationSec;
      this.audio.playFreeze();
      this.syncMusicState();
      this.renderer.vfx.spawnFloatingText(
        x,
        y - 34,
        `❄ FREEZE ${cfg.freezeDurationSec.toFixed(1)}s`,
        '#00e5ff',
        20,
        1.25,
      );
      return;
    }

    if (type === 'emp') {
      const size = this.renderer.getSize();
      const clearedNormal = this.waves.clearAllNormalWords();
      const lightningTargets: Array<{ x: number; y: number }> = [];

      let empBonus = 0;
      for (const nw of clearedNormal) {
        this.typing.clearLockIfMatches('word', nw.id);
        const pts = this.score.awardEmpWordClear(nw.text.length, this.waves.wave);
        empBonus += pts;
        lightningTargets.push({ x: nw.x, y: nw.y });
        this.renderer.vfx.spawnWordExplosion(nw.x, nw.y, '#ffb800', 14);
        this.renderer.vfx.spawnFloatingText(nw.x, nw.y, `+${pts}`, '#ffe066', 13, 0.75);
      }

      if (this.waves.activeBoss) {
        const boss = this.waves.activeBoss;
        const empDmg = calcEmpBossDamage(boss.currentHp, boss.maxHp);
        this.waves.applyBossEmpDamage(empDmg);
        lightningTargets.push({ x: boss.x, y: boss.y });
        const pct = Math.round((empDmg / boss.maxHp) * 100);
        this.renderer.vfx.spawnFloatingText(
          boss.x,
          boss.y - 34,
          pct > 0 ? `EMP -${pct}% • STUNNED!` : 'EMP STUN!',
          '#ffb800',
          19,
          1.3,
        );
      }

      const diag = Math.hypot(size.width, size.height);
      this.renderer.vfx.spawnEmpShockwave(x, y, lightningTargets, diag);
      this.renderer.addTrauma(0.55);
      this.audio.playEmp();
      this.renderer.vfx.spawnFloatingText(
        x,
        y - 34,
        empBonus > 0 ? `⚡ EMP BLAST! +${empBonus}` : '⚡ EMP BLAST!',
        '#ffb800',
        20,
        1.25,
      );
      return;
    }

    // Heal Power-up
    const healRes = this.score.applyHeal(cfg.healAmount);
    this.audio.playHeal();
    if (healRes.healedHp > 0 && healRes.overhealBonus > 0) {
      this.renderer.vfx.spawnFloatingText(
        x,
        y - 34,
        `✚ +${healRes.healedHp} HP  OVERHEAL +${healRes.overhealBonus}`,
        '#00ff88',
        18,
        1.3,
      );
    } else if (healRes.healedHp > 0) {
      this.renderer.vfx.spawnFloatingText(
        x,
        y - 34,
        `✚ +${healRes.healedHp} HP`,
        '#00ff88',
        20,
        1.2,
      );
    } else {
      this.renderer.vfx.spawnFloatingText(
        x,
        y - 34,
        `OVERHEAL +${healRes.overhealBonus}`,
        '#ffd166',
        20,
        1.25,
      );
    }
  }

  private applyPlayerDamage(damage: number, trauma: number, redFlash: number): boolean {
    const isDead = this.score.applyDamage(damage);
    this.renderer.addTrauma(trauma);
    this.renderer.triggerRedFlash(redFlash);

    if (isDead) {
      this.triggerGameOver();
      return true;
    }
    this.audio.playDamage();
    return false;
  }

  private triggerGameOver(): void {
    this.persistHighScoreIfNeeded();
    const wasNewRecord = this.score.getIsNewHighScore();
    this.typing.reset();
    this.phase = 'GAME_OVER';
    this.audio.setMusicState('paused');
    if (wasNewRecord && this.score.getScore() > 0) {
      this.audio.playNewHighScore();
    } else {
      this.audio.playGameOver();
    }
    const snapshot = this.buildHudSnapshot();
    this.callbacks.onHudUpdate(snapshot);
    this.callbacks.onGameOver(snapshot);
  }

  private persistHighScoreIfNeeded(): void {
    const currentScore = this.score.getScore();
    if (currentScore > this.highScores[this.selectedDifficulty]) {
      this.highScores = this.storage.saveHighScore(this.selectedDifficulty, currentScore);
      this.callbacks.onHighScoresChange({ ...this.highScores });
    }
  }

  private syncMusicState(): void {
    if (this.phase === 'PAUSED') {
      this.audio.setMusicState('paused');
    } else if (this.freezeRemaining > 0) {
      this.audio.setMusicState('freeze');
    } else if (this.phase === 'BOSS_FIGHT' || this.phase === 'BOSS_WARNING') {
      this.audio.setMusicState('boss');
    } else if (this.phase === 'PLAYING' || this.phase === 'WAVE_CLEAR') {
      this.audio.setMusicState('normal');
    } else {
      this.audio.setMusicState('menu');
    }
  }

  private handleVisibilityChange(): void {
    if (document.hidden && this.isActivePhase(this.phase)) {
      this.pauseGame('blur');
    }
  }

  private handleWindowBlur(): void {
    if (this.isActivePhase(this.phase)) {
      this.pauseGame('blur');
    }
  }

  private buildHudSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      pauseReason: this.pauseReason,
      stats: this.score.toStats(
        this.waves.wave,
        this.waves.waveSpawnedNormal,
        this.waves.waveQuota,
        this.freezeRemaining,
        this.freezeDuration,
      ),
      audio: this.audio.getSettings(),
      wordlistMode: this.wordlist.getMode(),
      effectiveWordlistMode: this.wordlist.getEffectiveMode(),
      activeWordCount: this.wordlist.getActiveWordCount(),
      bossActive: this.waves.activeBoss !== null,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildHudSnapshot());
  }
}
