import { createPico8Rugby } from './pico8-rugby.js';

const host = document.getElementById('game-host');
const crtOverlay = document.getElementById('crt-overlay');
const btnCrt = document.getElementById('btn-crt');
const btnSound = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const labelSound = document.getElementById('label-sound');
const btnPause = document.getElementById('btn-pause');
const iconPlay = document.getElementById('icon-play');
const iconPause = document.getElementById('icon-pause');
const labelPause = document.getElementById('label-pause');
const btnRestart = document.getElementById('btn-restart');

let crtOn = true;
let gameState = 'TITLE';

function syncCrt() {
  if (crtOverlay) crtOverlay.hidden = !crtOn;
  if (btnCrt) btnCrt.setAttribute('aria-pressed', String(crtOn));
}

function syncSound(enabled) {
  if (btnSound) btnSound.setAttribute('aria-pressed', String(enabled));
  if (iconSoundOn) iconSoundOn.hidden = !enabled;
  if (iconSoundOff) iconSoundOff.hidden = enabled;
  if (labelSound) labelSound.textContent = enabled ? 'Sound' : 'Muted';
}

function syncPause(state) {
  gameState = state;
  const isPlaying = state === 'PLAYING';
  if (iconPlay) iconPlay.hidden = isPlaying;
  if (iconPause) iconPause.hidden = !isPlaying;
  if (labelPause) {
    labelPause.textContent = isPlaying ? 'Pause' : state === 'PAUSED' ? 'Resume' : 'Play';
  }
}

function toggleCrt() {
  crtOn = !crtOn;
  syncCrt();
}

const game = host
  ? createPico8Rugby(host, {
      initialSound: true,
      onToggleCrt: toggleCrt,
      onStateChange({ state, soundEnabled }) {
        syncPause(state);
        syncSound(soundEnabled);
      },
    })
  : null;

syncCrt();
syncSound(true);
syncPause('TITLE');

btnCrt?.addEventListener('click', toggleCrt);

btnSound?.addEventListener('click', () => {
  game?.toggleSound();
});

btnPause?.addEventListener('click', () => {
  if (!game) return;
  if (gameState === 'PLAYING' || gameState === 'PAUSED') {
    game.togglePause();
  } else {
    game.startGame();
  }
});

btnRestart?.addEventListener('click', () => {
  game?.startGame();
});

window.addEventListener('beforeunload', () => {
  game?.destroy();
});
