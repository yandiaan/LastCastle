// Expanded view entry: mounts the DOM screen router. The siege runs only through game/bridge.ts.
import { unlockAudio } from './audio/sfx';
import { createRouter } from './screens/router';

const mount = document.getElementById('app');

if (mount) {
  // Mobile browsers need a user gesture before WebAudio can start.
  document.addEventListener('pointerdown', () => unlockAudio(), { once: true });
  createRouter(mount).start();
}
