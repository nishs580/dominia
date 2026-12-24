import { useEffect } from 'react';
import { useAuth } from '@clerk/clerk-expo';
import { syncAnalyticsSignedInUser } from '../lib/analytics';

// Clears the Analytics user id on sign-out (and if a different Clerk account
// becomes active), so a shared phone does not carry the previous player's id.
// It never sets one: AuthGate does that once its checks have passed
// (components/AuthGate.js). Nothing is sent without consent.
export default function AnalyticsLifecycle() {
  const { isLoaded, userId } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;
    syncAnalyticsSignedInUser(userId ?? null);
  }, [isLoaded, userId]);

  return null;
}
