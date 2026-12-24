// The complete list of Analytics events the app may send, with the parameters
// each one may carry. lib/analyticsCore.js drops any event not listed here and
// strips any parameter not listed for it, so a call site cannot leak player
// data (names, ids, coordinates) by passing extra fields. Every string value is
// also clamped to a short code (see analyticsCore.js cleanParams).
//
// Keep docs/analytics-events.md in step with this file; a test checks both ways.
// No imports: the tests load this file as plain text.
export const ANALYTICS_EVENTS = {
  onboarding_signup_started: ['method'],
  onboarding_auth_completed: ['method'],
  onboarding_email_verification_sent: ['method'],
  onboarding_step: ['step'],
  onboarding_complete: [],
  claim_start: ['free_claim'],
  claim_complete: ['free_claim'],
  claim_fail: ['stage', 'reason'],
  contest_start: [],
  defend_start: ['spend_stone'],
  contest_result: ['role', 'outcome'],
  push_open: ['kind', 'launch'],
  share: ['content_type'],
};

// Server error codes the claim screens already know. claim_fail sends one of
// these, or 'unknown'; never the raw error message or context.
export const CLAIM_FAIL_REASONS = [
  // startClaim (screens/MapScreen.js)
  'level_too_low',
  'insufficient_gold',
  'territory_already_claimed',
  'territory_being_claimed',
  'active_claim_in_progress',
  'claim_cooldown',
  // completeClaim (screens/ClaimSuccessScreen.js)
  'intent_expired',
  'intent_lapsed',
  'walk_not_verified',
  'claim_not_started',
  'intent_not_found',
  'player_not_found',
  'territory_not_found',
  // either
  'network_error',
  'no_token',
  'unauthorized',
];

/**
 * @param {unknown} code result.code from lib/claimApi.js
 * @returns {string} a CLAIM_FAIL_REASONS entry, or 'unknown'
 */
export function claimFailReason(code) {
  return CLAIM_FAIL_REASONS.includes(code) ? code : 'unknown';
}
