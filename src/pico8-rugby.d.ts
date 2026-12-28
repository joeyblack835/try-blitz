export interface Pico8RugbyState {
  state: 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';
  soundEnabled: boolean;
}

export interface Pico8RugbyOptions {
  initialSound?: boolean;
  onStateChange?: (info: Pico8RugbyState) => void;
  onToggleCrt?: () => void;
}

export interface Pico8RugbyHandle {
  startGame: () => void;
  togglePause: () => void;
  toggleSound: () => void;
  isSoundEnabled: () => boolean;
  getState: () => Pico8RugbyState['state'];
  destroy: () => void;
}

export declare function createPico8Rugby(
  container: HTMLElement,
  options?: Pico8RugbyOptions
): Pico8RugbyHandle;
