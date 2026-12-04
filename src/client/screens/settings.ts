// Settings toggle row (sound, reduced motion) reachable from briefing and result.
import { isSoundEnabled, playSfx } from '../audio/sfx';
import { button, h, toast } from '../ui/dom';
import { motionOff, soundOff, soundOn } from '../ui/icons';
import { isReducedMotion } from '../ui/preferences';
import { updateSettings } from './state';

export const createSettingsRow = (): HTMLElement => {
  const row = h('div', { className: 'lc-actions lc-settings', role: 'group', ariaLabel: 'Settings' });

  const save = (sound: boolean, reducedMotion: boolean): void => {
    updateSettings({ sound, reducedMotion })
      .catch(() => toast('Could not save settings', { variant: 'error' }))
      .finally(render);
    render();
  };

  function render(): void {
    const sound = isSoundEnabled();
    const reduced = isReducedMotion();
    row.replaceChildren(
      button(sound ? 'Sound on' : 'Sound off', {
        variant: 'ghost',
        icon: sound ? soundOn({ size: 16 }) : soundOff({ size: 16 }),
        ariaPressed: sound,
        onClick: () => {
          save(!sound, reduced);
          if (!sound) playSfx('click');
        },
      }),
      button(reduced ? 'Motion reduced' : 'Motion on', {
        variant: 'ghost',
        icon: motionOff({ size: 16 }),
        ariaPressed: reduced,
        onClick: () => save(sound, !reduced),
      }),
    );
  }

  render();
  return row;
};
