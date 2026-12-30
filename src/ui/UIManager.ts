import { DIFFICULTY_CONFIGS } from '../config/balance';
import { GameEngine } from '../core/GameEngine';
import { parseCustomWordlist } from '../services/WordlistService';
import type {
  AudioSettings,
  Difficulty,
  HighScoresMap,
  HudSnapshot,
  WordlistMode,
} from '../types/game';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required DOM element: #${id}`);
  return el as T;
}

export class UIManager {
  private readonly engine: GameEngine;

  // Screens / Modals
  private readonly screenStart = getEl('screen-start');
  private readonly modalWordlist = getEl('modal-wordlist');
  private readonly modalPause = getEl('modal-pause');
  private readonly screenGameOver = getEl('screen-gameover');

  // HUD Top
  private readonly hudScore = getEl('hud-score');
  private readonly hudBest = getEl('hud-best');
  private readonly hudNewBest = getEl('hud-new-best');
  private readonly hudComboPill = getEl('hud-combo-pill');
  private readonly hudCombo = getEl('hud-combo');
  private readonly hudComboMult = getEl('hud-combo-mult');
  private readonly hudWave = getEl('hud-wave');
  private readonly hudWavePhase = getEl('hud-wave-phase');
  private readonly hudWaveProgress = getEl('hud-wave-progress');
  private readonly hudFreezeWrap = getEl('hud-freeze-wrap');
  private readonly hudFreezeTime = getEl('hud-freeze-time');
  private readonly hudFreezeFill = getEl('hud-freeze-fill');

  // HUD Bottom
  private readonly hudHpFill = getEl('hud-hp-fill');
  private readonly hudHpText = getEl('hud-hp-text');
  private readonly hudWpm = getEl('hud-wpm');
  private readonly hudAcc = getEl('hud-acc');

  // Start Screen
  private readonly diffCards = Array.from(document.querySelectorAll<HTMLButtonElement>('.diff-card'));
  private readonly startWordlistTitle = getEl('start-wordlist-title');
  private readonly startWordlistSub = getEl('start-wordlist-sub');

  // Wordlist Modal
  private readonly wordlistTextarea = getEl<HTMLTextAreaElement>('wordlist-textarea');
  private readonly wordlistFileInput = getEl<HTMLInputElement>('wordlist-file-input');
  private readonly wordlistValidCount = getEl('wordlist-valid-count');
  private readonly wordlistPreview = getEl('wordlist-preview');
  private readonly wordlistFeedback = getEl('wordlist-feedback');
  private readonly modeRadios = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[name="wordlist-mode"]'),
  );

  // Pause Modal
  private readonly pauseReasonText = getEl('pause-reason-text');

  // Game Over Screen
  private readonly goNewRecord = getEl('gameover-new-record');
  private readonly goScore = getEl('go-score');
  private readonly goWave = getEl('go-wave');
  private readonly goWpm = getEl('go-wpm');
  private readonly goAcc = getEl('go-acc');
  private readonly goCombo = getEl('go-combo');
  private readonly goWords = getEl('go-words');
  private readonly goDiffNote = getEl('go-diff-note');

  // Audio buttons across screens
  private readonly btnHudMute = getEl<HTMLButtonElement>('btn-hud-mute');
  private readonly btnHudBgm = getEl<HTMLButtonElement>('btn-hud-bgm');
  private readonly btnHudSfx = getEl<HTMLButtonElement>('btn-hud-sfx');
  private readonly btnStartMute = getEl<HTMLButtonElement>('btn-start-mute');
  private readonly btnStartBgm = getEl<HTMLButtonElement>('btn-start-bgm');
  private readonly btnStartSfx = getEl<HTMLButtonElement>('btn-start-sfx');
  private readonly btnPauseMute = getEl<HTMLButtonElement>('btn-pause-mute');
  private readonly btnPauseBgm = getEl<HTMLButtonElement>('btn-pause-bgm');
  private readonly btnPauseSfx = getEl<HTMLButtonElement>('btn-pause-sfx');

  // Cache previous strings to avoid needless DOM mutations during high-FPS loops
  private cache = new Map<string, string>();

  constructor(engine: GameEngine) {
    this.engine = engine;
    this.bindEvents();
  }

  private bindEvents(): void {
    // Difficulty selection
    for (const card of this.diffCards) {
      card.addEventListener('click', () => {
        const diff = card.dataset.diff as Difficulty | undefined;
        if (!diff) return;
        this.engine.audio.unlock();
        this.engine.setDifficulty(diff);
        this.syncDifficultyCards(diff);
      });
    }

    // Start button
    getEl('btn-start-game').addEventListener('click', () => {
      this.engine.startGame();
    });

    // HUD controls
    getEl('btn-hud-pause').addEventListener('click', () => {
      this.engine.audio.unlock();
      this.engine.togglePause();
    });

    // Pause controls
    getEl('btn-resume').addEventListener('click', () => this.engine.resumeGame());
    getEl('btn-pause-restart').addEventListener('click', () => this.engine.startGame());
    getEl('btn-pause-home').addEventListener('click', () => this.engine.returnToStart());

    // Game Over controls
    getEl('btn-go-retry').addEventListener('click', () => this.engine.startGame());
    getEl('btn-go-home').addEventListener('click', () => this.engine.returnToStart());

    // Audio buttons
    for (const btn of [this.btnHudMute, this.btnStartMute, this.btnPauseMute]) {
      btn.addEventListener('click', () => this.engine.toggleMasterMute());
    }
    for (const btn of [this.btnHudBgm, this.btnStartBgm, this.btnPauseBgm]) {
      btn.addEventListener('click', () => this.engine.toggleBgmMute());
    }
    for (const btn of [this.btnHudSfx, this.btnStartSfx, this.btnPauseSfx]) {
      btn.addEventListener('click', () => this.engine.toggleSfxMute());
    }

    // Custom Wordlist modal
    getEl('btn-open-wordlist').addEventListener('click', () => this.openWordlistModal());
    getEl('btn-close-wordlist').addEventListener('click', () => this.closeWordlistModal());
    getEl('btn-cancel-wordlist').addEventListener('click', () => this.closeWordlistModal());
    getEl('btn-save-wordlist').addEventListener('click', () => this.handleSaveWordlist());
    getEl('btn-reset-wordlist').addEventListener('click', () => this.handleResetWordlist());

    this.wordlistTextarea.addEventListener('input', () => {
      this.refreshWordlistPreview(this.wordlistTextarea.value);
    });

    this.wordlistFileInput.addEventListener('change', () => {
      void this.handleFileUpload();
    });

    this.modalWordlist.addEventListener('click', (e) => {
      if (e.target === this.modalWordlist) {
        this.closeWordlistModal();
      }
    });
  }

  updateHud(snapshot: HudSnapshot): void {
    const { phase, pauseReason, stats, audio, effectiveWordlistMode, activeWordCount } = snapshot;

    // 1. Toggle screen visibility
    this.screenStart.classList.toggle('hidden', phase !== 'START');
    this.modalPause.classList.toggle('hidden', phase !== 'PAUSED');
    this.screenGameOver.classList.toggle('hidden', phase !== 'GAME_OVER');

    if (phase === 'START') {
      this.syncDifficultyCards(stats.difficulty);
    }

    if (phase === 'PAUSED') {
      const reasonMsg =
        pauseReason === 'blur'
          ? 'Tự động tạm dừng khi chuyển tab/cửa sổ để tránh tụt máu oan.'
          : 'Trò chơi đã tạm dừng — nhịp rơi và đồng hồ WPM đã đóng băng.';
      this.setText(this.pauseReasonText, 'pause-reason', reasonMsg);
    }

    // 2. Top HUD metrics
    this.setText(this.hudScore, 'score', stats.score.toLocaleString('en-US'));
    this.setText(this.hudBest, 'best', stats.highScore.toLocaleString('en-US'));
    this.hudNewBest.classList.toggle('hidden', !(stats.isNewHighScore && stats.score > 0));

    this.setText(this.hudCombo, 'combo', String(stats.combo));
    this.setText(this.hudComboMult, 'combo-mult', `×${stats.comboMultiplier.toFixed(1)}`);
    this.hudComboPill.classList.toggle('combo-hot', stats.combo >= 10 && stats.combo < 80);
    this.hudComboPill.classList.toggle('combo-overdrive', stats.combo >= 80);

    // Wave & Boss progress bar
    this.setText(this.hudWave, 'wave', `WAVE ${stats.wave}`);
    const isBoss = phase === 'BOSS_WARNING' || phase === 'BOSS_FIGHT' || snapshot.bossActive;
    const isClear = phase === 'WAVE_CLEAR';
    const phaseLabel = isBoss
      ? 'BOSS ACTIVE'
      : isClear
        ? 'CLEARED'
        : `${stats.waveSpawned}/${stats.waveQuota}`;
    this.setText(this.hudWavePhase, 'wave-phase', phaseLabel);
    this.hudWavePhase.classList.toggle('boss-tag', isBoss);
    this.hudWaveProgress.classList.toggle('boss-fill', isBoss);
    const pct = isBoss || isClear ? 100 : Math.round(stats.waveProgress * 100);
    this.setStyleWidth(this.hudWaveProgress, 'wave-prog', `${pct}%`);

    // Freeze countdown bar
    const isFrozen = stats.freezeRemaining > 0 && stats.freezeDuration > 0;
    this.hudFreezeWrap.classList.toggle('hidden', !isFrozen);
    if (isFrozen) {
      this.setText(this.hudFreezeTime, 'freeze-t', `${stats.freezeRemaining.toFixed(1)}s`);
      const freezePct = Math.max(0, Math.min(100, (stats.freezeRemaining / stats.freezeDuration) * 100));
      this.setStyleWidth(this.hudFreezeFill, 'freeze-w', `${freezePct.toFixed(1)}%`);
    }

    // 3. Bottom HUD: HP, WPM, Accuracy
    const hpRatio = stats.maxHp > 0 ? Math.max(0, stats.hp / stats.maxHp) : 0;
    this.setStyleWidth(this.hudHpFill, 'hp-w', `${(hpRatio * 100).toFixed(1)}%`);
    this.hudHpFill.classList.toggle('hp-warn', hpRatio <= 0.5 && hpRatio > 0.25);
    this.hudHpFill.classList.toggle('hp-critical', hpRatio <= 0.25);
    this.setText(this.hudHpText, 'hp-txt', `${Math.ceil(stats.hp)} / ${stats.maxHp}`);
    this.setText(this.hudWpm, 'wpm', String(stats.wpm));
    this.setText(this.hudAcc, 'acc', `${stats.accuracy.toFixed(stats.accuracy % 1 === 0 ? 0 : 1)}%`);

    // 4. Start screen wordlist status badge
    const modeLabel =
      effectiveWordlistMode === 'custom_only'
        ? `Chỉ từ tự nạp (${activeWordCount} từ)`
        : effectiveWordlistMode === 'mixed'
          ? `Trộn chung (${activeWordCount} từ)`
          : `Mặc định (${activeWordCount} từ tiếng Anh)`;
    this.setText(this.startWordlistTitle, 'wl-title', `Bộ từ hiện tại: ${modeLabel}`);
    const wlSub =
      effectiveWordlistMode === 'default'
        ? 'Phân tầng tự nhiên từ ngắn đến dài theo độ khó & Wave.'
        : 'Đã ghi nhớ bộ từ riêng của bạn cho các lần mở lại sau.';
    this.setText(this.startWordlistSub, 'wl-sub', wlSub);

    // 5. Audio button labels/states
    this.syncAudioButtons(audio);
  }

  updateHighScores(scores: HighScoresMap): void {
    const diffs: Difficulty[] = ['beginner', 'easy', 'normal', 'hard'];
    for (const d of diffs) {
      const el = document.querySelector<HTMLElement>(`[data-hs="${d}"]`);
      if (el) {
        el.textContent = `Best: ${scores[d].toLocaleString('en-US')}`;
      }
    }
  }

  showGameOver(snapshot: HudSnapshot): void {
    const { stats } = snapshot;
    const diffCfg = DIFFICULTY_CONFIGS[stats.difficulty];
    this.goNewRecord.classList.toggle('hidden', !(stats.isNewHighScore && stats.score > 0));
    this.goScore.textContent = stats.score.toLocaleString('en-US');
    this.goWave.textContent = String(stats.wave);
    this.goWpm.textContent = String(stats.wpm);
    this.goAcc.textContent = `${stats.accuracy.toFixed(stats.accuracy % 1 === 0 ? 0 : 1)}%`;
    this.goCombo.textContent = String(stats.maxCombo);
    this.goWords.textContent = String(stats.wordsDestroyed);
    this.goDiffNote.textContent = `Độ khó: ${diffCfg.label} (×${diffCfg.scoreMultiplier.toFixed(1)}) • Kỷ lục hiện tại: ${stats.highScore.toLocaleString('en-US')} • Boss hạ gục: ${stats.bossesDefeated}`;
  }

  private syncDifficultyCards(selected: Difficulty): void {
    for (const card of this.diffCards) {
      card.classList.toggle('selected', card.dataset.diff === selected);
    }
  }

  private syncAudioButtons(audio: AudioSettings): void {
    const masterText = audio.masterMuted ? '🔇' : '🔊';
    for (const btn of [this.btnHudMute, this.btnStartMute]) {
      this.setText(btn, `btn-m-${btn.id}`, masterText);
      btn.classList.toggle('muted', audio.masterMuted);
    }
    this.setText(this.btnPauseMute, 'btn-pm', audio.masterMuted ? '🔇 Âm thanh: TẮT' : '🔊 Âm thanh: BẬT');
    this.btnPauseMute.classList.toggle('muted', audio.masterMuted);

    const bgmOff = audio.masterMuted || audio.bgmMuted;
    for (const btn of [this.btnHudBgm, this.btnStartBgm]) {
      btn.classList.toggle('muted', bgmOff);
    }
    this.setText(this.btnPauseBgm, 'btn-pbgm', audio.bgmMuted ? 'BGM: TẮT' : 'BGM: BẬT');
    this.btnPauseBgm.classList.toggle('muted', bgmOff);

    const sfxOff = audio.masterMuted || audio.sfxMuted;
    for (const btn of [this.btnHudSfx, this.btnStartSfx]) {
      btn.classList.toggle('muted', sfxOff);
    }
    this.setText(this.btnPauseSfx, 'btn-psfx', audio.sfxMuted ? 'SFX: TẮT' : 'SFX: BẬT');
    this.btnPauseSfx.classList.toggle('muted', sfxOff);
  }

  private openWordlistModal(): void {
    const data = this.engine.wordlist.getData();
    this.wordlistTextarea.value =
      data.rawText ||
      data.words.map((w) => (data.meanings?.[w] ? `${w} : ${data.meanings[w]}` : w)).join('\n');
    const selectedMode: WordlistMode =
      data.mode === 'custom_only' || data.mode === 'mixed' ? data.mode : 'mixed';
    for (const radio of this.modeRadios) {
      radio.checked = radio.value === selectedMode;
    }
    this.setFeedback('', '');
    this.refreshWordlistPreview(this.wordlistTextarea.value);
    this.modalWordlist.classList.remove('hidden');
    this.engine.setModalOpen(true);
    this.wordlistTextarea.focus();
  }

  private closeWordlistModal(): void {
    this.modalWordlist.classList.add('hidden');
    this.engine.setModalOpen(false);
    this.wordlistFileInput.value = '';
  }

  private refreshWordlistPreview(rawText: string): { validCount: number; rejectedCount: number; duplicateCount: number } {
    const parsed = parseCustomWordlist(rawText);
    const meaningCount = Object.keys(parsed.meanings).length;
    let label = `${parsed.words.length} từ hợp lệ`;
    if (meaningCount > 0) {
      label += ` • ${meaningCount} có nghĩa TV`;
    }
    if (parsed.rejectedCount > 0) {
      label += ` (đã lọc bỏ ${parsed.rejectedCount} mục lỗi)`;
    }
    this.wordlistValidCount.textContent = label;
    this.wordlistValidCount.style.color =
      parsed.words.length > 0 ? 'var(--neon-green)' : 'var(--text-muted)';

    this.wordlistPreview.innerHTML = '';
    const sample = parsed.words.slice(0, 12);
    for (const w of sample) {
      const chip = document.createElement('span');
      chip.className = 'preview-chip';
      const meaning = parsed.meanings[w];
      if (meaning) {
        chip.textContent = `${w} `;
        const meaningSpan = document.createElement('span');
        meaningSpan.className = 'preview-chip-meaning';
        meaningSpan.textContent = `— ${meaning}`;
        chip.appendChild(meaningSpan);
      } else {
        chip.textContent = w;
      }
      this.wordlistPreview.appendChild(chip);
    }
    if (parsed.words.length > 12) {
      const more = document.createElement('span');
      more.className = 'preview-chip';
      more.style.opacity = '0.75';
      more.textContent = `+${parsed.words.length - 12} từ nữa`;
      this.wordlistPreview.appendChild(more);
    }

    return {
      validCount: parsed.words.length,
      rejectedCount: parsed.rejectedCount,
      duplicateCount: parsed.duplicateCount,
    };
  }

  private async handleFileUpload(): Promise<void> {
    const file = this.wordlistFileInput.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.txt') && file.type && !file.type.startsWith('text/')) {
      this.setFeedback('Vui lòng chọn file văn bản định dạng .txt.', 'error');
      this.wordlistFileInput.value = '';
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseCustomWordlist(text);
      if (parsed.words.length === 0) {
        this.setFeedback(
          `File "${file.name}" rỗng hoặc không chứa từ tiếng Anh/số hợp lệ (đã giữ nguyên dữ liệu cũ).`,
          'error',
        );
        return;
      }
      this.wordlistTextarea.value = text;
      this.refreshWordlistPreview(text);
      this.setFeedback(
        `Đã nạp ${parsed.words.length} từ hợp lệ từ "${file.name}". Nhấn "Lưu & Áp dụng" để kích hoạt.`,
        'success',
      );
    } catch {
      this.setFeedback('Không thể đọc file đã chọn. Hãy thử lại với file .txt UTF-8.', 'error');
    } finally {
      this.wordlistFileInput.value = '';
    }
  }

  private handleSaveWordlist(): void {
    const rawText = this.wordlistTextarea.value;
    const parsed = parseCustomWordlist(rawText);
    if (parsed.words.length === 0) {
      this.engine.resetCustomWordlist();
      this.setFeedback(
        'Danh sách trống hoặc không có từ hợp lệ — đã tự động giữ chế độ bộ từ mặc định an toàn.',
        'error',
      );
      return;
    }

    const chosenMode: WordlistMode =
      this.modeRadios.find((r) => r.checked)?.value === 'custom_only' ? 'custom_only' : 'mixed';

    const meaningCount = Object.keys(parsed.meanings).length;
    this.engine.saveCustomWordlist({
      mode: chosenMode,
      rawText,
      words: parsed.words,
      meanings: parsed.meanings,
      updatedAt: Date.now(),
    });

    const modeDesc = chosenMode === 'custom_only' ? 'Chỉ từ tự nạp' : 'Trộn chung mặc định';
    const meaningDesc = meaningCount > 0 ? `, ${meaningCount} từ có nghĩa tiếng Việt` : '';
    this.setFeedback(
      `Đã lưu ${parsed.words.length} từ hợp lệ (${modeDesc}${meaningDesc}).`,
      'success',
    );
    window.setTimeout(() => {
      if (!this.modalWordlist.classList.contains('hidden')) {
        this.closeWordlistModal();
      }
    }, 520);
  }

  private handleResetWordlist(): void {
    this.engine.resetCustomWordlist();
    this.wordlistTextarea.value = '';
    this.refreshWordlistPreview('');
    this.setFeedback('Đã khôi phục về bộ từ tiếng Anh mặc định.', 'success');
  }

  private setFeedback(msg: string, tone: '' | 'error' | 'success'): void {
    this.wordlistFeedback.textContent = msg;
    this.wordlistFeedback.classList.toggle('is-error', tone === 'error');
    this.wordlistFeedback.classList.toggle('is-success', tone === 'success');
  }

  private setText(el: HTMLElement, key: string, value: string): void {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    el.textContent = value;
  }

  private setStyleWidth(el: HTMLElement, key: string, value: string): void {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    el.style.width = value;
  }
}
