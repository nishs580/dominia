import { useEffect } from 'react';
import { useAuth } from '@clerk/clerk-expo';
import { setCrashUser } from '../lib/crashReporting';

// Tags crash reports with the signed-in player's opaque Clerk user id (the same
// id the backend keys players.clerk_id on), and clears it on sign-out so a
// later crash on a shared device is not blamed on the previous player.
export default function CrashReportingLifecycle() {
  const { isLoaded, userId } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;
    setCrashUser(userId ?? null);
  }, [isLoaded, userId]);

  return null;
}
