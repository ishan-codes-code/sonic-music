import { useEffect } from 'react';
import { useRouter } from 'expo-router';

/**
 * Bounce target for the admin route guards (admin-songs / admin-storage /
 * admin-users): a signed-in non-admin must never see the admin screen.
 *
 * Settings is a root-stack screen pushed under the admin screen, so a
 * plain replace('/settings') would stack a SECOND Settings entry on top
 * of the existing one (back would then land on the stale copy below).
 * Pop back to the Settings entry already in the stack instead; only
 * replace when there is nothing to pop to (deep link onto the admin
 * route with an otherwise empty stack).
 */
export function AdminSettingsBounce() {
  const router = useRouter();

  useEffect(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  }, [router]);

  return null;
}
