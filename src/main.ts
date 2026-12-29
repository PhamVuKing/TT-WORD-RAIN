import './styles/theme.css';
import './styles/hud.css';
import './styles/modals.css';

import { GameEngine } from './core/GameEngine';
import { UIManager } from './ui/UIManager';

function bootstrap(): void {
  const arena = document.getElementById('arena-container');
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;

  if (!arena || !canvas) {
    throw new Error('Missing game container or canvas element');
  }

  let ui: UIManager | null = null;

  const engine = new GameEngine(canvas, {
    onHudUpdate: (snapshot) => {
      ui?.updateHud(snapshot);
    },
    onHighScoresChange: (scores) => {
      ui?.updateHighScores(scores);
    },
    onGameOver: (snapshot) => {
      ui?.showGameOver(snapshot);
    },
  });

  ui = new UIManager(engine);
  ui.updateHighScores(engine.getHighScores());

  const syncCanvasSize = () => {
    const rect = arena.getBoundingClientRect();
    engine.resize(rect.width, rect.height);
  };

  syncCanvasSize();

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(syncCanvasSize);
    observer.observe(arena);
  }
  window.addEventListener('resize', syncCanvasSize);

  // Clean up on page unload
  window.addEventListener('beforeunload', () => {
    engine.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
