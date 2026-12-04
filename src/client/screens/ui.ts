// Small DOM helpers shared by the expanded-view screens.
import { playSfx } from '../audio/sfx';
import { button, h, svgNode, type ButtonOptions } from '../ui/dom';

export const iconEl = (markup: string): Element => {
  const el = svgNode(markup);
  if (el === null) return h('span');
  el.classList.add('lc-icon');
  return el;
};

/** Primary buttons play the click SFX before running their handler. */
export const primaryButton = (label: string, opts: ButtonOptions): HTMLButtonElement => {
  const { onClick, ...rest } = opts;
  return button(label, {
    ...rest,
    variant: 'primary',
    onClick: (event) => {
      playSfx('click');
      onClick?.(event);
    },
  });
};

export const screenTitle = (title: string, badge?: string): HTMLElement =>
  h('header', { className: 'lc-screen-head' }, [
    h('h1', { className: 'lc-title' }, title),
    badge === undefined ? null : h('span', { className: 'lc-badge lc-badge--gold' }, badge),
  ]);
