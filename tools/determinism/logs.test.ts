import { describe, expect, it } from 'vitest';
import { generateLogs } from './logs';

describe('determinism log generator', () => {
  it('same seed yields identical logs', () => {
    expect(generateLogs(7, 6)).toEqual(generateLogs(7, 6));
  });
});
