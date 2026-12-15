/**
 * lib/publicProfile.js
 *
 * View model for another player's profile in the Figma layout
 * (screens/PublicProfileAccordionScreen.js; plan 2026-11-30-002 U2).
 * Figma designs only the player's own profile, so the public one borrows its
 * language: a header, a Territories accordion and a Statistics accordion.
 * Territories held is a plain count — the legacy "held / cap" ratio is not
 * shown here. React-free and CommonJS so the plain-node jest suite loads it.
 */

const { calcLevel } = require('./formulas');

function nonNegInt(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function tierLabel(tier) {
  if (typeof tier !== 'string' || tier.trim() === '') return null;
  return tier.trim().toUpperCase();
}

/**
 * @param {object} args
 * @param {object|null} args.player players row: username, xp, current_streak
 * @param {Array<object>} [args.territories] territory rows: id, territory_name, tier
 * @returns {{
 *   username: string|null, level: number,
 *   territories: Array<{key:string, name:string|null, tier:string|null}>,
 *   stats: {level:number, xp:number, territoriesHeld:number, currentStreak:number}
 * }}
 */
function publicProfileView({ player, territories }) {
  const xp = nonNegInt(player?.xp);
  const level = calcLevel(xp);
  const rows = (Array.isArray(territories) ? territories : []).map((terr, i) => {
    const name = typeof terr?.territory_name === 'string' && terr.territory_name.trim() !== ''
      ? terr.territory_name
      : null;
    return { key: String(terr?.id ?? `${name ?? 'territory'}-${i}`), name, tier: tierLabel(terr?.tier) };
  });
  return {
    username: player?.username ?? null,
    level,
    territories: rows,
    stats: {
      level,
      xp,
      territoriesHeld: rows.length,
      currentStreak: nonNegInt(player?.current_streak),
    },
  };
}

module.exports = { publicProfileView };
