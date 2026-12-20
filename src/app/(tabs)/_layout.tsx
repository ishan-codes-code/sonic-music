import { Home, Library, Search } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, Pressable, StyleSheet, View } from 'react-native';

import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';

// The interpolator type itself is not exported from the package root;
// derive it from the options type instead of casting.
type BottomTabSceneStyleInterpolator = NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']>;
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/ui/text';
import {
  DETAIL_PUSH_OPACITY,
  SCENE_INPUT_RANGE,
  TAB_SWITCH_OPACITY,
  TAB_SWITCH_TRANSLATE_Y,
  getActiveTabName,
} from '@/lib/tabTransitions';
import MiniplayerScreen from '@/features/miniplayer/screens/MiniplayerScreen';
import { useAuthStore } from '@/features/auth/store/authStore';

// ─── Design tokens ────────────────────────────────────────────────────────────

const ACTIVE_COLOR = '#FFFFFF';
const INACTIVE_COLOR = '#E6E6E6';

// ─── Tab config ───────────────────────────────────────────────────────────────

const TABS = [
  { name: 'home', label: 'Home', Icon: Home },
  { name: 'search', label: 'Search', Icon: Search },
  { name: 'library', label: 'Library', Icon: Library },
] as const;

// ─── Scene transitions ────────────────────────────────────────────────────────
// Native-driver friendly (opacity + transform only). Stops come from the
// tested tables in lib/tabTransitions so config and tests cannot drift.

const SCREEN_WIDTH = Dimensions.get('window').width;

const TAB_SWITCH_SPEC = {
  animation: 'timing',
  config: { duration: 220, easing: Easing.bezier(0.16, 1, 0.3, 1) },
} as const;

const tabSwitchSceneStyleInterpolator: BottomTabSceneStyleInterpolator = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: SCENE_INPUT_RANGE,
      outputRange: TAB_SWITCH_OPACITY,
      extrapolate: 'clamp',
    }),
    transform: [
      {
        translateY: current.progress.interpolate({
          inputRange: SCENE_INPUT_RANGE,
          outputRange: TAB_SWITCH_TRANSLATE_Y,
          extrapolate: 'clamp',
        }),
      },
    ],
  },
});

const detailPushSceneStyleInterpolator: BottomTabSceneStyleInterpolator = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: SCENE_INPUT_RANGE,
      outputRange: DETAIL_PUSH_OPACITY,
      extrapolate: 'clamp',
    }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: SCENE_INPUT_RANGE,
          outputRange: [SCREEN_WIDTH, 0, SCREEN_WIDTH],
          extrapolate: 'clamp',
        }),
      },
    ],
  },
});

// ─── Animated Tab Item ────────────────────────────────────────────────────────

function TabItem({
  tab,
  isActive,
  onPress,
}: {
  tab: (typeof TABS)[number];
  isActive: boolean;
  onPress: () => void;
}) {
  const { Icon } = tab;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(isActive ? 1 : 0.5)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: isActive ? 1 : 0.96,
        duration: 200,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: isActive ? 1 : 0.5,
        duration: 200,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
        useNativeDriver: true,
      }),
    ]).start();
  }, [isActive]);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={tab.label}
      className="flex-1 items-center justify-center py-1"
    >
      {/* scale + opacity must stay inline — Tailwind can't express Animated values */}
      <Animated.View
        className="items-center justify-center gap-1"
        style={{ transform: [{ scale: scaleAnim }], opacity: opacityAnim }}
      >
        <Icon
          size={23}
          color={isActive ? ACTIVE_COLOR : INACTIVE_COLOR}
          strokeWidth={isActive ? 2.5 : 1.8}
        />
        <Text
          // One family/weight for both states: toggling fontWeight here
          // swapped the loaded ClashDisplay 700 for the system font at
          // 400 and made labels jump width on every tab switch. Active
          // state comes from color + the opacity animation above.
          className="text-[10px] tracking-[0.15px] font-heading-medium"
          style={{
            color: isActive ? ACTIVE_COLOR : INACTIVE_COLOR,
          }}
          numberOfLines={1}
        >
          {tab.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ─── Spotify-style Tab Bar ────────────────────────────────────────────────────

function SpotifyTabBar({ state, navigation }: Pick<BottomTabBarProps, 'state' | 'navigation'>) {
  const insets = useSafeAreaInsets();
  const activeTabName = getActiveTabName(state);
  return (
    <View
      className="absolute bottom-0 left-0 right-0"
    >
      <LinearGradient
        // The gradient now starts much higher, providing a smoother fade
        colors={['transparent', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.95)']}
        locations={[0, 0.3, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View
        className="flex-row pt-14 px-1"
        style={{ paddingBottom: Math.max(insets.bottom, 8) }}
      >
        {TABS.map((tab) => {
          const route = state.routes.find((r) => r.name === tab.name);
          const isActive = activeTabName === tab.name;
          const onPress = () => {
            if (!route) {
              return;
            }
            // Standard tab-bar pattern: emit tabPress (native-stack pops a
            // nested stack to top on re-press), then navigate unless already
            // focused or prevented. Never router.push: push to a focused tab
            // with a nested Stack appends a duplicate screen instance.
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isActive && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };
          return (
            <TabItem
              key={tab.name}
              tab={tab}
              isActive={isActive}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────

export default function TabLayout() {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  return (
    <>
    <Tabs
      tabBar={(props) => <SpotifyTabBar state={props.state} navigation={props.navigation} />}
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true,
        transitionSpec: TAB_SWITCH_SPEC,
        sceneStyleInterpolator: tabSwitchSceneStyleInterpolator,
      }}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="collections/[id]" options={{ href: null, freezeOnBlur: false, sceneStyleInterpolator: detailPushSceneStyleInterpolator }} />
      <Tabs.Screen name="song/[id]" options={{ href: null, sceneStyleInterpolator: detailPushSceneStyleInterpolator }} />
      <Tabs.Screen name="p/[id]" options={{ href: null, sceneStyleInterpolator: detailPushSceneStyleInterpolator }} />

    </Tabs>
    {/* Miniplayer lives here (authenticated only, as it did in the root
        AuthGuard): it shows only on screens with the bottom tab bar, and
        root-stack screens sliding over (tabs) cover it during their
        transition. No pathname list. */}
    {isAuthenticated ? <MiniplayerScreen /> : null}
    </>
  );
}