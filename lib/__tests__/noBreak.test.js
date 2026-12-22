const { NBSP, noBreak } = require('../noBreak');

describe('noBreak', () => {
  test('turns every space into a non-breaking space', () => {
    expect(noBreak('SIGN IN »')).toBe(`SIGN${NBSP}IN${NBSP}»`);
    expect(noBreak('FORGOT PASSWORD?')).toBe(`FORGOT${NBSP}PASSWORD?`);
  });
  test('leaves text without spaces, and non-strings, alone', () => {
    expect(noBreak('BACK')).toBe('BACK');
    expect(noBreak(null)).toBeNull();
    const node = { type: 'span' };
    expect(noBreak(node)).toBe(node);
  });
  test('reads the same to the eye: only the space characters change', () => {
    expect(noBreak('A B').replace(new RegExp(NBSP, 'g'), ' ')).toBe('A B');
  });
});
