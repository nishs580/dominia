// lib/shareTerritory.js
// Sharing a claimed territory: text only, through the system share menu.
//
// CJS so jest can require it without a transform; React Native's Share is
// required lazily and tests inject a fake through `deps`.

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.nish_s.dominia';

/**
 * The link in a shared territory, and the only place it is built. It is the
 * store page until the "Deeplinks Basic" task defines a per-territory link.
 */
function territoryLink() {
  return PLAY_STORE_URL;
}

function shareTerritoryMessage(t, { territoryName }) {
  return t('shareTerritory.message', { territory: territoryName, link: territoryLink() });
}

/** Opens the share menu. Closing it without sending, or a failure, does nothing. */
async function shareTerritory({ t, territoryName, deps }) {
  try {
    // eslint-disable-next-line global-require
    const { Share } = deps ?? require('react-native');
    await Share.share({ message: shareTerritoryMessage(t, { territoryName }) });
  } catch (_) { /* dismissed or unavailable */ }
}

module.exports = { territoryLink, shareTerritoryMessage, shareTerritory };
