// The privacy policy address, from one build setting: EXPO_PUBLIC_PRIVACY_POLICY_URL
// (an EAS environment variable, or .env locally). Not set, empty or not an
// https address means there is no policy page yet: the consent screen and
// Profile > Privacy then hide their links. No address is ever written here.
// No imports: the tests load this file as plain text.

/** @returns {string} the https URL, or '' when none is configured */
export function getPrivacyPolicyUrl() {
  const url = (process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ?? '').trim();
  return url.startsWith('https://') ? url : '';
}
