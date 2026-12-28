import { useEffect, useRef, useState } from 'react';
import { Monitor, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { createPico8Rugby, type Pico8RugbyHandle } from './pico8-rugby.js';

export default function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Pico8RugbyHandle | null>(null);
  const [crtOn, setCrtOn] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [gameState, setGameState] = useState<'TITLE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER'>('TITLE');

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const handle = createPico8Rugby(el, {
      initialSound: true,
      onToggleCrt: () => {
        setCrtOn((prev) => !prev);
      },
      onStateChange: ({ state, soundEnabled }) => {
        setGameState(state);
        setSoundOn(soundEnabled);
      },
    });
    gameRef.current = handle;

    return () => {
      handle.destroy();
      gameRef.current = null;
    };
  }, []);

  const handleToggleCrt = () => {
    setCrtOn((prev) => !prev);
  };

  const handleToggleSound = () => {
    gameRef.current?.toggleSound();
  };

  const handleTogglePause = () => {
    const handle = gameRef.current;
    if (!handle) return;
    if (gameState === 'PLAYING' || gameState === 'PAUSED') {
      handle.togglePause();
    } else {
      handle.startGame();
    }
  };

  const handleRestart = () => {
    gameRef.current?.startGame();
  };

  return (
    <main className="flex h-full w-full flex-col items-center justify-center bg-[#101014] px-4 py-4 select-none">
      {/* Authentic compact PICO-8 console bezel framing the 128x128 canvas */}
      <div className="flex flex-col items-center gap-3">
        <div
          className="relative rounded-sm border border-[#2a2a35] bg-[#1a1a22] p-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)]"
        >
          <div className="pico-screen relative overflow-hidden bg-black">
            <div ref={hostRef} className="h-full w-full" />
            {crtOn && (
              <div
                aria-hidden="true"
                className="pico-scanlines pointer-events-none absolute inset-0"
              />
            )}
          </div>
        </div>

        {/* Single-row hardware control bar */}
        <div className="flex w-full items-center justify-between gap-2 text-xs text-[#c2c3c7]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleCrt}
              aria-pressed={crtOn}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffec27] ${
                crtOn
                  ? 'border-[#ffec27] bg-[#1d2b53] text-[#ffec27]'
                  : 'border-[#333340] bg-[#1a1a22] text-[#c2c3c7] hover:border-[#5f574f] hover:text-[#fff1e8]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CRT</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundOn}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffec27] ${
                soundOn
                  ? 'border-[#00e436] bg-[#0d2b1c] text-[#00e436]'
                  : 'border-[#333340] bg-[#1a1a22] text-[#c2c3c7] hover:border-[#5f574f] hover:text-[#fff1e8]'
              }`}
            >
              {soundOn ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{soundOn ? 'Sound' : 'Muted'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePause}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#333340] bg-[#1a1a22] px-2.5 py-1.5 text-[#fff1e8] transition-colors whitespace-nowrap shrink-0 hover:border-[#5f574f] focus-visible:outline-2 focus-visible:outline-[#ffec27]"
            >
              {gameState === 'PLAYING' ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{gameState === 'PAUSED' ? 'Resume' : 'Play'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              aria-label="Restart game"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#333340] bg-[#1a1a22] px-2.5 py-1.5 text-[#fff1e8] transition-colors whitespace-nowrap shrink-0 hover:border-[#5f574f] focus-visible:outline-2 focus-visible:outline-[#ffec27]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restart</span>
            </button>
          </div>
        </div>

        {/* Quiet unboxed key legend */}
        <p className="text-center text-[11px] tracking-wide text-[#83769c]">
          Tap lane or A/D pass · Q/E skip-pass · C CRT · M sound · P pause
        </p>
      </div>
    </main>
  );
}
