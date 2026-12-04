// Transient full-screen panels: loading, submitting and error.
import { button, h, panel } from '../ui/dom';
import { skull } from '../ui/icons';
import { iconEl, screenTitle } from './ui';

export const createStatusScreen = (message: string): HTMLElement =>
  h('div', { className: 'lc-screen lc-screen--status' }, [
    screenTitle('Last Castle'),
    panel(h('p', { className: 'lc-line', role: 'status', ariaLive: 'polite' }, message), { variant: 'inset' }),
  ]);

export const createLoadingScreen = (): HTMLElement => createStatusScreen('Loading...');

export const createSubmittingScreen = (): HTMLElement => createStatusScreen('Verifying your siege...');

export type ErrorOptions = {
  message: string;
  backLabel: string;
  onBack: () => void;
};

export const createErrorScreen = (opts: ErrorOptions): HTMLElement =>
  h('div', { className: 'lc-screen lc-screen--error' }, [
    screenTitle('Last Castle'),
    panel(
      h('p', { className: 'lc-notice', role: 'alert' }, [iconEl(skull({ size: 16 })), h('strong', null, opts.message)]),
      { variant: 'danger' },
    ),
    button(opts.backLabel, { fullWidth: true, onClick: opts.onBack }),
  ]);
