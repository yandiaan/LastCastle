// Forge Your Raid (B-10). Implemented by the raid-editor task; the screen router mounts it.

export type RaidEditorOptions = {
  /** Returns to the previous screen (result). */
  onBack: () => void;
};

export const createRaidEditorScreen = (_opts: RaidEditorOptions): HTMLElement => {
  const el = document.createElement('section');
  el.textContent = 'Forge Your Raid — coming soon';
  return el;
};
