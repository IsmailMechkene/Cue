import { describe, expect, it } from 'vitest';
import { groupByMood, moodOf } from '../src/lib/voiceMoods';

describe('voice moods', () => {
  it('takes the first word that names a mood', () => {
    expect(moodOf('laid-back, casual')).toBe('calm');
    expect(moodOf('deep, confident')).toBe('deep');
    expect(moodOf('warm, captivating storyteller')).toBe('warm');
    expect(moodOf('enthusiast, quirky attitude')).toBe('bright');
    expect(moodOf('Professional, Bright')).toBe('clear');
    expect(moodOf('mysterious')).toBe('other');
    expect(moodOf('')).toBe('other');
  });

  it('groups in mood order and drops empty groups', () => {
    const groups = groupByMood([
      { id: 'a', tone: 'deep' },
      { id: 'b', tone: 'warm' },
      { id: 'c', tone: 'warm, soft' },
    ]);
    expect(groups.map((g) => [g.id, g.voices.map((v) => v.id)])).toEqual([
      ['warm', ['b', 'c']],
      ['deep', ['a']],
    ]);
  });
});
