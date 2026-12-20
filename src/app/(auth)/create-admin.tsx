import { useNavigation } from 'expo-router';
import React, { useEffect } from 'react';
import {
  SignupScreen,
  clearPendingAdminToken,
  peekPendingAdminToken,
} from '@/features/auth';
import { useServerStore } from '@/features/server';

/**
 * Post-setup admin signup: the same signup form titled "Create admin
 * account", with the setup token field open and prefilled. The token travels
 * in memory only (peeked here, never in route params) and only reads when it
 * was issued for the current server. Leaving this route clears it — back,
 * Login, or app close need no recovery, since normal signup has the token
 * line. An `(auth)` route, so AuthGuard stays silent for unauthenticated
 * users and can never override the wizard's navigation here.
 */
export default function CreateAdminRoute() {
  const navigation = useNavigation();
  const serverUrl = useServerStore((s) => s.serverUrl);
  const token = peekPendingAdminToken(serverUrl);

  useEffect(() => {
    // beforeRemove fires only on genuine route removal — subscribing never
    // clears, so StrictMode remounts can't drop the prefilled token.
    const unsubscribe = navigation.addListener('beforeRemove', () => {
      clearPendingAdminToken();
    });
    return unsubscribe;
  }, [navigation]);

  return (
    <SignupScreen
      title="Create admin account"
      subtitle="Create the admin account for your server."
      initialSetupToken={token}
      initialSetupTokenServerUrl={serverUrl}
    />
  );
}
