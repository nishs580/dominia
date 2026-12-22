const fs = require('fs');
const path = require('path');
const {
  CHANNELS,
  DEFAULT_CHANNEL_ID,
  buildKotlin,
  buildStringsXml,
} = require('../withNotificationChannels');

describe('withNotificationChannels', () => {
  test('channel ids match the backend, plus the default channel', () => {
    // Backend list: dominia-backend src/shared/notifications/channels.ts
    expect(CHANNELS.map((c) => c.id).sort()).toEqual(
      ['alliance', 'chat', 'claims_contests', 'general', 'rewards_streaks'],
    );
  });

  test('importance per channel (cannot be changed after release)', () => {
    const importance = Object.fromEntries(CHANNELS.map((c) => [c.id, c.importance]));
    expect(importance).toEqual({
      claims_contests: 'HIGH',
      chat: 'HIGH',
      alliance: 'DEFAULT',
      rewards_streaks: 'DEFAULT',
      general: 'DEFAULT',
    });
  });

  test('firebase.json default channel is one the app creates', () => {
    const firebase = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'firebase.json'), 'utf8'),
    );
    const id = firebase['react-native'].messaging_android_notification_channel_id;
    expect(id).toBe(DEFAULT_CHANNEL_ID);
    expect(CHANNELS.some((c) => c.id === id)).toBe(true);
  });

  test('every channel has an English and a Russian name', () => {
    for (const c of CHANNELS) {
      expect(c.en).toBeTruthy();
      expect(c.ru).toBeTruthy();
    }
  });

  test('Kotlin creates every channel in the app package', () => {
    const kt = buildKotlin('com.nish_s.dominia');
    expect(kt).toMatch(/^package com\.nish_s\.dominia\n/);
    for (const c of CHANNELS) {
      expect(kt).toContain(
        `NotificationChannel("${c.id}", context.getString(R.string.notif_channel_${c.id}), NotificationManager.IMPORTANCE_${c.importance})`,
      );
    }
  });

  test('strings XML escapes "&" and holds every channel name', () => {
    const en = buildStringsXml('en');
    expect(en).toContain('<string name="notif_channel_claims_contests">Claims &amp; contests</string>');
    expect(en).not.toMatch(/>[^<]*&(?!amp;)[^<]*</);
    const ru = buildStringsXml('ru');
    for (const c of CHANNELS) {
      expect(ru).toContain(`name="notif_channel_${c.id}"`);
    }
  });
});
