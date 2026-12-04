// LAST CASTLE — Tiny DOM helpers for Dev B screens (zero frameworks, zero casts).

export type ChildInput =
  | Node
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly ChildInput[];

export type ElementAttrs = {
  id?: string;
  className?: string;
  title?: string;
  role?: string;
  tabIndex?: number;
  type?: string;
  disabled?: boolean;
  ariaLabel?: string;
  ariaSelected?: boolean;
  ariaPressed?: boolean;
  ariaHidden?: boolean;
  ariaLive?: 'polite' | 'assertive' | 'off';
  dataset?: Readonly<Record<string, string | undefined>>;
  style?: Readonly<Record<string, string | undefined>>;
  attrs?: Readonly<Record<string, string | number | boolean | undefined>>;
  onClick?: (event: MouseEvent) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  onInput?: (event: Event) => void;
  onChange?: (event: Event) => void;
};

function appendChildInput(parent: Node, input: ChildInput): void {
  if (input === null || input === undefined || typeof input === 'boolean') {
    return;
  }
  if (typeof input === 'string' || typeof input === 'number') {
    parent.appendChild(document.createTextNode(String(input)));
    return;
  }
  if (input instanceof Node) {
    parent.appendChild(input);
    return;
  }
  for (const item of input) {
    appendChildInput(parent, item);
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: ElementAttrs | null,
  children?: ChildInput,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);

  if (attrs) {
    if (attrs.id !== undefined) el.id = attrs.id;
    if (attrs.className !== undefined) el.className = attrs.className;
    if (attrs.title !== undefined) el.title = attrs.title;
    if (attrs.role !== undefined) el.setAttribute('role', attrs.role);
    if (attrs.tabIndex !== undefined) el.tabIndex = attrs.tabIndex;
    if (attrs.type !== undefined) el.setAttribute('type', attrs.type);
    if (attrs.disabled !== undefined) {
      if (attrs.disabled) {
        el.setAttribute('disabled', '');
      } else {
        el.removeAttribute('disabled');
      }
    }
    if (attrs.ariaLabel !== undefined) el.setAttribute('aria-label', attrs.ariaLabel);
    if (attrs.ariaSelected !== undefined) {
      el.setAttribute('aria-selected', attrs.ariaSelected ? 'true' : 'false');
    }
    if (attrs.ariaPressed !== undefined) {
      el.setAttribute('aria-pressed', attrs.ariaPressed ? 'true' : 'false');
    }
    if (attrs.ariaHidden !== undefined) {
      el.setAttribute('aria-hidden', attrs.ariaHidden ? 'true' : 'false');
    }
    if (attrs.ariaLive !== undefined) el.setAttribute('aria-live', attrs.ariaLive);

    if (attrs.dataset) {
      for (const [key, value] of Object.entries(attrs.dataset)) {
        if (value !== undefined) el.dataset[key] = value;
      }
    }

    if (attrs.style) {
      for (const [prop, value] of Object.entries(attrs.style)) {
        if (value !== undefined) el.style.setProperty(prop, value);
      }
    }

    if (attrs.attrs) {
      for (const [key, value] of Object.entries(attrs.attrs)) {
        if (value === undefined || value === false) continue;
        el.setAttribute(key, value === true ? '' : String(value));
      }
    }

    const baseEl: HTMLElement = el;
    if (attrs.onClick) baseEl.addEventListener('click', attrs.onClick);
    if (attrs.onKeyDown) baseEl.addEventListener('keydown', attrs.onKeyDown);
    if (attrs.onInput) baseEl.addEventListener('input', attrs.onInput);
    if (attrs.onChange) baseEl.addEventListener('change', attrs.onChange);
  }

  if (children !== undefined) {
    appendChildInput(el, children);
  }

  return el;
}

/** Parses an inline SVG string (e.g. from icons.ts) into a live DOM Element. */
export function svgNode(svgMarkup: string): Element | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg') return null;
  return document.importNode(root, true);
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export type ButtonOptions = {
  variant?: ButtonVariant;
  icon?: string;
  iconOnly?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  id?: string;
  ariaLabel?: string;
  ariaPressed?: boolean;
  title?: string;
  onClick?: (event: MouseEvent) => void;
};

export function button(label: string, opts?: ButtonOptions): HTMLButtonElement {
  const variant = opts?.variant ?? 'secondary';
  const classes = ['lc-btn', `lc-btn--${variant}`];
  if (opts?.fullWidth) classes.push('lc-btn--full');
  if (opts?.iconOnly) classes.push('lc-btn--icon');
  if (opts?.className) classes.push(opts.className);

  const children: ChildInput[] = [];
  if (opts?.icon) {
    const iconEl = svgNode(opts.icon);
    if (iconEl) {
      iconEl.classList.add('lc-icon');
      children.push(iconEl);
    }
  }
  if (!opts?.iconOnly) {
    children.push(h('span', null, label));
  }

  const btnAttrs: ElementAttrs = {
    className: classes.join(' '),
    type: opts?.type ?? 'button',
  };
  if (opts?.id !== undefined) btnAttrs.id = opts.id;
  if (opts?.disabled !== undefined) btnAttrs.disabled = opts.disabled;
  if (opts?.ariaPressed !== undefined) btnAttrs.ariaPressed = opts.ariaPressed;
  if (opts?.onClick !== undefined) btnAttrs.onClick = opts.onClick;

  if (opts?.ariaLabel !== undefined) {
    btnAttrs.ariaLabel = opts.ariaLabel;
  } else if (opts?.iconOnly) {
    btnAttrs.ariaLabel = label;
  }

  if (opts?.title !== undefined) {
    btnAttrs.title = opts.title;
  } else if (opts?.iconOnly) {
    btnAttrs.title = label;
  }

  return h('button', btnAttrs, children);
}

export type PanelVariant = 'default' | 'raised' | 'inset' | 'parchment' | 'danger';

export type PanelOptions = {
  variant?: PanelVariant;
  title?: string;
  className?: string;
  id?: string;
  tag?: 'section' | 'div' | 'article' | 'aside';
};

export function panel(children: ChildInput, opts?: PanelOptions): HTMLElement {
  const classes = ['lc-panel'];
  if (opts?.variant && opts.variant !== 'default') {
    classes.push(`lc-panel--${opts.variant}`);
  }
  if (opts?.className) {
    classes.push(opts.className);
  }

  const content: ChildInput[] = [];
  if (opts?.title) {
    content.push(h('h2', { className: 'lc-panel__title' }, opts.title));
  }
  content.push(children);

  const attrs: ElementAttrs = { className: classes.join(' ') };
  if (opts?.id !== undefined) attrs.id = opts.id;

  const tag = opts?.tag ?? 'section';
  return h(tag, attrs, content);
}

export type ToastVariant = 'info' | 'success' | 'error';

export type ToastOptions = {
  variant?: ToastVariant;
  durationMs?: number;
};

let toastRegionEl: HTMLElement | null = null;

function ensureToastRegion(): HTMLElement {
  if (toastRegionEl && toastRegionEl.isConnected) {
    return toastRegionEl;
  }
  const region = h('div', {
    className: 'lc-toast-region',
    role: 'status',
    ariaLive: 'polite',
  });
  document.body.appendChild(region);
  toastRegionEl = region;
  return region;
}

export function toast(message: string, opts?: ToastOptions): HTMLElement {
  const region = ensureToastRegion();
  const variant = opts?.variant ?? 'info';
  const classes = ['lc-toast'];
  if (variant !== 'info') {
    classes.push(`lc-toast--${variant}`);
  }

  const item = h('div', { className: classes.join(' ') }, message);
  region.appendChild(item);

  const duration = opts?.durationMs ?? 2600;
  if (duration > 0) {
    window.setTimeout(() => {
      item.remove();
    }, duration);
  }

  return item;
}
