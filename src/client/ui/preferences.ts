// LAST CASTLE — User preference wiring (sound + reduced motion).

import type { UserSettings } from '../../shared/types';
import { setSoundEnabled } from '../audio/sfx';

const REDUCED_MOTION_CLASS = 'reduced-motion';

let reducedMotionEnabled = false;

export function applyReducedMotion(on: boolean): void {
  reducedMotionEnabled = on;
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.toggle(REDUCED_MOTION_CLASS, on);
  }
}

export function isReducedMotion(): boolean {
  return reducedMotionEnabled;
}

export function initPreferences(settings: UserSettings): void {
  setSoundEnabled(settings.sound);
  applyReducedMotion(settings.reducedMotion);
}
