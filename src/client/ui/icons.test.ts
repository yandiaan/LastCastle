import { describe, expect, it } from 'vitest';
import {
  ICONS,
  air,
  armor,
  crown,
  ghost,
  gold,
  heart,
  heartEmpty,
  magic,
  motionOff,
  physical,
  share,
  shield,
  skull,
  soundOff,
  soundOn,
  sword,
  trophy,
} from './icons';
import { PALETTE_ENTRIES } from './palette';
import { SFX_NAMES, playSfx, setSoundEnabled, unlockAudio } from '../audio/sfx';

const EXPORTED_ICONS = {
  physical,
  magic,
  air,
  ghost,
  armor,
  gold,
  heart,
  heartEmpty,
  crown,
  skull,
  sword,
  shield,
  soundOn,
  soundOff,
  motionOff,
  trophy,
  share,
};

describe('UI pixel icons', () => {
  it('exports all 17 required icons and matches ICONS map', () => {
    expect(Object.keys(EXPORTED_ICONS).sort()).toEqual(Object.keys(ICONS).sort());
    expect(Object.keys(EXPORTED_ICONS)).toHaveLength(17);
  });

  for (const [name, fn] of Object.entries(EXPORTED_ICONS)) {
    it(`${name}() returns a crispEdges inline SVG containing pixel rects`, () => {
      const svg = fn();
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('shape-rendering="crispEdges"');
      expect(svg).toContain('<rect ');
      expect(svg).toContain('aria-hidden="true"');
    });
  }

  it('supports custom size and accessible label options', () => {
    const svg = crown({ size: 24, label: 'Warlord crown', className: 'lc-icon' });
    expect(svg).toContain('width="24"');
    expect(svg).toContain('height="24"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Warlord crown"');
    expect(svg).toContain('class="lc-icon"');
  });
});

describe('Shared palette', () => {
  it('defines at most 32 valid hex colors', () => {
    expect(PALETTE_ENTRIES.length).toBeGreaterThan(0);
    expect(PALETTE_ENTRIES.length).toBeLessThanOrEqual(32);
    for (const [, hex] of PALETTE_ENTRIES) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('Procedural SFX safety', () => {
  it('never throws when AudioContext is unavailable', () => {
    setSoundEnabled(true);
    expect(() => unlockAudio()).not.toThrow();
    for (const name of SFX_NAMES) {
      expect(() => playSfx(name)).not.toThrow();
    }
    setSoundEnabled(false);
    expect(() => playSfx('build')).not.toThrow();
  });
});
