// Standalone review page for Forge Your Raid (B-10). Not registered in devvit.json.
// Open with: npx vite src/client -> http://localhost:5173/raid.html?fixture

import { FIXTURE_TODAY } from './fixtures/today';
import { createRaidEditorScreen } from './screens/raid';
import { toast } from './ui/dom';
import { initPreferences } from './ui/preferences';

const root = document.getElementById('raid-root');

if (root) {
  initPreferences(FIXTURE_TODAY.me.settings);
  const screen = createRaidEditorScreen({
    onBack: () => {
      toast('Back to Result screen (standalone preview)');
    },
  });
  root.replaceChildren(screen);
}
