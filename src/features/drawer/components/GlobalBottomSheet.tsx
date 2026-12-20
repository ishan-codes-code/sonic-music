import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { BackHandler, Dimensions, type LayoutChangeEvent } from 'react-native';
import BottomSheet, { BottomSheetView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { useDrawerStore } from '../store/drawerStore';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const BottomSheetWithLayout = BottomSheet as unknown as React.ComponentType<
  React.ComponentProps<typeof BottomSheet> & { onLayout?: () => void }
>;

// Constant gorhom props hoisted so every prop is referentially stable across
// renders (the store clearing `content` after close still re-renders, but
// gorhom no longer sees new config objects).
const SHEET_CONTAINER_STYLE = { zIndex: 9999, elevation: 9999 };
const SHEET_BACKGROUND_STYLE = { backgroundColor: "#0a0a0a" };
const SHEET_HANDLE_STYLE = { backgroundColor: "#a1a1aa" };
const SHEET_ANIMATION_CONFIGS = {
  damping: 32,
  stiffness: 300,
  mass: 0.5,
  overshootClamping: true,
  restDisplacementThreshold: 0.01,
  restSpeedThreshold: 0.01,
} as unknown as React.ComponentProps<typeof BottomSheet>['animationConfigs'];

export const GlobalBottomSheet = () => {
  const sheetRef = useRef<BottomSheet>(null);
  const isMounted = useRef(false);
  // Generation that last snapped the sheet open. A -1 change event is
  // only honoured for this generation (see handleSheetChange).
  const snappedOpenIdRef = useRef(-1);
  const content = useDrawerStore((s) => s.content);
  const snapPoint = useDrawerStore((s) => s.snapPoint);
  const close = useDrawerStore((s) => s.close);
  const isOpen = useDrawerStore((s) => s.isOpen);
  const openId = useDrawerStore((s) => s.openId);

  useEffect(() => {
    if (!isMounted.current) {
      isMounted.current = true;
      return;
    }

    if (!isOpen) {
      sheetRef.current?.close();
      return;
    }

    if (snapPoint !== undefined) {
      // Fixed snap points (incl. content swaps while open, which bump
      // openId): defer one frame so gorhom applies a just-changed snap
      // array before the snap lands.
      const raf = requestAnimationFrame(() => {
        snappedOpenIdRef.current = openId;
        sheetRef.current?.snapToIndex(0);
      });
      return () => cancelAnimationFrame(raf);
    }

    // Dynamic sizing: no snap here. BottomSheetView is keyed by openId
    // and reports its fresh height via onLayout, which snaps (see
    // handleContentLayout) — snapping now would animate against a stale
    // or not-yet-measured height and pop open in two stages.
  }, [isOpen, openId, snapPoint]);

  // Handle hardware back button
  useEffect(() => {
    const onBackPress = () => {
      if (isOpen) {
        close();
        return true;
      }
      return false;
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [isOpen, close]);

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.6}
        pressBehavior="close"
      />
    ),
    []
  );

  const handleSheetChange = useCallback((index: number) => {
    if (index !== -1) return;
    const state = useDrawerStore.getState();
    // Only the generation that snapped the sheet open may be dismissed
    // by reaching -1. A previous sheet's late -1 (close animation
    // finishing after a rapid reopen) or an already-closed store must
    // not dismiss freshly opened content.
    if (!state.isOpen || state.openId !== snappedOpenIdRef.current) return;
    close();
  }, [close]);

  // Dynamic-sizing snap gate: fires when the freshly keyed
  // BottomSheetView has measured the new content. The rAF lets gorhom's
  // own layout callback update its animated content height first.
  const handleContentLayout = useCallback((event: LayoutChangeEvent) => {
    if (event.nativeEvent.layout.height <= 0) return;
    const { isOpen: openNow, openId: layoutOpenId } = useDrawerStore.getState();
    if (!openNow) return;
    requestAnimationFrame(() => {
      const state = useDrawerStore.getState();
      if (!state.isOpen || state.openId !== layoutOpenId) return;
      snappedOpenIdRef.current = layoutOpenId;
      sheetRef.current?.snapToIndex(0);
    });
  }, []);

  const handleLayout = useCallback(() => {
    isMounted.current = true;
  }, []);

  const snapPoints = useMemo(
    () => (snapPoint !== undefined ? (Array.isArray(snapPoint) ? snapPoint : [snapPoint]) : undefined),
    [snapPoint],
  );

  return (
    <BottomSheetWithLayout
      ref={sheetRef}
      index={-1}
      onLayout={handleLayout}
      containerStyle={SHEET_CONTAINER_STYLE}
      snapPoints={snapPoints}
      enableDynamicSizing={snapPoint === undefined}
      maxDynamicContentSize={SCREEN_HEIGHT * 0.9}
      enablePanDownToClose
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={SHEET_BACKGROUND_STYLE}
      handleIndicatorStyle={SHEET_HANDLE_STYLE}
      backdropComponent={renderBackdrop}
      animationConfigs={SHEET_ANIMATION_CONFIGS}
      onChange={handleSheetChange}
    >
      {snapPoint === undefined ? (
        // Keyed by generation: every open() remounts and re-measures, so
        // the snap in handleContentLayout always targets fresh height.
        <BottomSheetView key={openId} onLayout={handleContentLayout}>
          {content}
        </BottomSheetView>
      ) : (
        content
      )}
    </BottomSheetWithLayout>
  );
};
