/**
 * lib/__tests__/shareTerritory.test.js — sharing a claimed territory.
 */

const i18next = require('i18next');
const { territoryLink, shareTerritoryMessage, shareTerritory } = require('../shareTerritory');

const STORE = 'https://play.google.com/store/apps/details?id=com.nish_s.dominia';

const translator = async (lng) => {
  const i18n = i18next.createInstance();
  // eslint-disable-next-line global-require, import/no-dynamic-require
  const translation = require(`../../locales/${lng}.json`);
  await i18n.init({ lng, resources: { [lng]: { translation } }, interpolation: { escapeValue: false } });
  return i18n.t;
};

test('the link is the Play Store page for now', () => {
  expect(territoryLink()).toBe(STORE);
});

test.each(['en', 'ru'])('%s message names the territory and ends with the link', async (lng) => {
  const message = shareTerritoryMessage(await translator(lng), { territoryName: "Smith's Park & Pond" });
  expect(message).toContain("Smith's Park & Pond");
  expect(message.endsWith(STORE)).toBe(true);
  expect(message).not.toMatch(/\{\{|\}\}/);
});

test('shares text only', async () => {
  const Share = { share: jest.fn(async () => ({ action: 'sharedAction' })) };
  await shareTerritory({ t: await translator('en'), territoryName: 'Cubbon Park', deps: { Share } });
  expect(Share.share).toHaveBeenCalledTimes(1);
  expect(Object.keys(Share.share.mock.calls[0][0])).toEqual(['message']);
});

test('closing the menu or a failure does nothing visible', async () => {
  const t = await translator('en');
  const dismissed = { share: async () => ({ action: 'dismissedAction' }) };
  const broken = { share: async () => { throw new Error('no activity'); } };
  await expect(shareTerritory({ t, territoryName: 'X', deps: { Share: dismissed } })).resolves.toBeUndefined();
  await expect(shareTerritory({ t, territoryName: 'X', deps: { Share: broken } })).resolves.toBeUndefined();
});
