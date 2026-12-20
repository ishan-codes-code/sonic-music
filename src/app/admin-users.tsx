import { useAuthStore } from '@/features/auth/store/authStore';
import { AdminUsersScreen } from '@/features/server/screens/AdminUsersScreen';
import { AdminSettingsBounce } from '@/features/server/components/AdminSettingsBounce';

/**
 * Admin-only route guard: a signed-in non-admin (including a missing role,
 * which always means non-admin) is bounced back to Settings. Other states
 * render the screen — AuthGuard owns unauthenticated routing, and the screen
 * itself reports a stale 403 (demoted mid-session) inline.
 *
 * A root-stack screen (not a tab): tab screens stay mounted, which would
 * keep a stale user list across visits.
 */
export default function AdminUsersRoute() {
  const status = useAuthStore((s) => s.status);
  const role = useAuthStore((s) => s.user?.role);

  if (status === 'authenticated' && role !== 'admin') {
    return <AdminSettingsBounce />;
  }
  return <AdminUsersScreen />;
}
