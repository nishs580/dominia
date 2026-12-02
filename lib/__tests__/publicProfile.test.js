const { publicProfileView } = require('../publicProfile');

const terr = (i, extra = {}) => ({ id: `t${i}`, territory_name: `Park ${i}`, tier: 'small', ...extra });

describe('publicProfileView', () => {
  test('36 territories give 36 rows and a plain held count, no cap', () => {
    const v = publicProfileView({
      player: { username: 'VARYAG', xp: 11903, current_streak: 4 },
      territories: Array.from({ length: 36 }, (_, i) => terr(i)),
    });
    expect(v.territories).toHaveLength(36);
    expect(v.stats.territoriesHeld).toBe(36);
    expect(v.stats.xp).toBe(11903);
    expect(v.stats.currentStreak).toBe(4);
    expect(v.username).toBe('VARYAG');
    expect(JSON.stringify(v)).not.toMatch(/cap/i);
  });

  test('level comes from xp', () => {
    expect(publicProfileView({ player: { xp: 0 }, territories: [] }).level).toBe(1);
    const high = publicProfileView({ player: { xp: 11903 }, territories: [] }).level;
    expect(high).toBeGreaterThan(1);
    expect(high).toBe(publicProfileView({ player: { xp: 11903 } }).stats.level);
  });

  test('tier is uppercased; a missing tier is null', () => {
    const v = publicProfileView({ player: {}, territories: [terr(1, { tier: 'medium' }), terr(2, { tier: null })] });
    expect(v.territories.map((r) => r.tier)).toEqual(['MEDIUM', null]);
  });

  test('a missing or blank name is null so the screen can use its fallback', () => {
    const v = publicProfileView({ player: {}, territories: [terr(1, { territory_name: null }), terr(2, { territory_name: '  ' })] });
    expect(v.territories.map((r) => r.name)).toEqual([null, null]);
    expect(new Set(v.territories.map((r) => r.key)).size).toBe(2);
  });

  test('no player or territories: zeros, never NaN', () => {
    const v = publicProfileView({ player: null });
    expect(v.territories).toEqual([]);
    expect(v.stats).toEqual({ level: 1, xp: 0, territoriesHeld: 0, currentStreak: 0 });
    expect(v.username).toBeNull();
    const bad = publicProfileView({ player: { xp: 'abc', current_streak: -3 } });
    expect(bad.stats.xp).toBe(0);
    expect(bad.stats.currentStreak).toBe(0);
  });
});
