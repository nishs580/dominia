const {
  getTutorialCard,
  setTutorialCard,
  clearTutorialCard,
  onTutorialCard,
  getTutorialDeckActive,
  setTutorialDeckActive,
  onTutorialDeckActive,
} = require('../tutorialMapStore');

afterEach(() => {
  clearTutorialCard();
  setTutorialDeckActive(false);
});

test('starts empty, holds the card that is set, and clears', () => {
  expect(getTutorialCard()).toBeNull();
  setTutorialCard('claiming');
  expect(getTutorialCard()).toBe('claiming');
  clearTutorialCard();
  expect(getTutorialCard()).toBeNull();
});

test('subscribers hear every change; unsubscribe stops them', () => {
  const seen = [];
  const off = onTutorialCard((id) => seen.push(id));
  setTutorialCard('howToStart');
  setTutorialCard('endGoal');
  clearTutorialCard();
  off();
  setTutorialCard('claiming');
  expect(seen).toEqual(['howToStart', 'endGoal', null]);
});

test('setting the same card again does not notify', () => {
  const fn = jest.fn();
  const off = onTutorialCard(fn);
  setTutorialCard('claiming');
  setTutorialCard('claiming');
  off();
  expect(fn).toHaveBeenCalledTimes(1);
});

test('a throwing subscriber does not stop the others', () => {
  const good = jest.fn();
  const offBad = onTutorialCard(() => {
    throw new Error('boom');
  });
  const offGood = onTutorialCard(good);
  setTutorialCard('attackDefend');
  offBad();
  offGood();
  expect(good).toHaveBeenCalledWith('attackDefend');
});

describe('deck active (Figma 505:81 item 8)', () => {
  test('starts off, follows set, and is independent of the card', () => {
    expect(getTutorialDeckActive()).toBe(false);
    setTutorialDeckActive(true);
    expect(getTutorialDeckActive()).toBe(true);
    expect(getTutorialCard()).toBeNull();
    setTutorialDeckActive(false);
    expect(getTutorialDeckActive()).toBe(false);
  });

  test('notifies once per change; repeats are ignored; unsubscribe stops it', () => {
    const seen = [];
    const off = onTutorialDeckActive((v) => seen.push(v));
    setTutorialDeckActive(true);
    setTutorialDeckActive(true);
    setTutorialDeckActive(false);
    off();
    setTutorialDeckActive(true);
    expect(seen).toEqual([true, false]);
  });
});
