(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  function bootstrap() {
    const canvas = global.document.getElementById('game-canvas');
    if (!canvas) {
      console.error('G0514 initialization failed: #game-canvas element not found.');
      return;
    }

    const LOGICAL_WIDTH = 960;
    const LOGICAL_HEIGHT = 540;

    const frameElement = canvas.parentElement;
    const stageElement = frameElement ? frameElement.parentElement : null;

    const renderer = new Crucible.Renderer(canvas, {
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight: LOGICAL_HEIGHT,
      frameElement,
      stageElement,
    });

    const controls = new Crucible.Controls(canvas, {
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight: LOGICAL_HEIGHT,
      mapClientToLogical: (clientX, clientY) => renderer.screenToLogical(clientX, clientY),
    });

    const levelManager = new Crucible.LevelManager();
    const progression = new Crucible.ProgressionManager({
      totalLevels: levelManager.getLevelCount(),
    });
    const player = new Crucible.Player();
    const puzzle = new Crucible.PuzzleMechanics();
    const tutorial = new Crucible.TutorialController();
    const particles = new Crucible.ParticleSystem({
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight: LOGICAL_HEIGHT,
    });
    const audio = new Crucible.AudioSystem({ document: global.document });
    const ui = new Crucible.UI(global.document);

    const engine = new Crucible.GameEngine({
      controls,
      levelManager,
      progression,
      player,
      collision: Crucible.Collision,
      puzzle,
      tutorial,
      particles,
      audio,
      renderer,
      ui,
    });

    engine.init();
    engine.start();

    global.__crucibleEngine = engine;
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
