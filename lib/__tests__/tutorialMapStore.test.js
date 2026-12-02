const { getTutorialCard, setTutorialCard, clearTutorialCard, onTutorialCard } = require('../tutorialMapStore');

afterEach(() => clearTutorialCard());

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
