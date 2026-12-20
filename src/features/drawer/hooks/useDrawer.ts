import { useMemo } from 'react';
import { useDrawerStore } from '../store/drawerStore';

/**
 * Hook to interact with the global bottom sheet/drawer.
 *
 * Subscribes to the stable `open`/`close` actions only, so consumers never
 * re-render when the drawer opens or closes (which would bypass React.memo
 * on every song card). The returned object identity is stable.
 */
export const useBottomSheet = () => {
  const open = useDrawerStore((s) => s.open);
  const close = useDrawerStore((s) => s.close);
  return useMemo(() => ({ open, close }), [open, close]);
};
