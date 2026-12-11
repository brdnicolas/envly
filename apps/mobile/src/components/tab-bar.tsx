import type { BottomTabBarProps } from 'expo-router/tabs';
import { router } from 'expo-router';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons, type IconName } from '@/components/icon';
import { Avatar } from '@/components/primitives';
import { Colors, Radius } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';

const HEIGHT = 54;
const GLASS = isLiquidGlassAvailable();

/** Room to leave under scrolling content in a tab so its last item clears the floating bar. */
export const TAB_BAR_SPACE = HEIGHT + 24;

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: 'Mes listes', icon: Icons.lists, active: Icons.listsFill },
  discover: {
    label: 'Découvrir',
    icon: Icons.sparkles,
    active: Icons.sparkles,
  },
  friends: { label: 'Recherche', icon: Icons.search, active: Icons.search },
  profile: { label: 'Profil', icon: Icons.person, active: Icons.person },
};
/** The "+" sits in the capsule, after this many tabs (the middle). */
const ADD_AFTER = 2;

function Glass({ style, children }: { style: object; children: ReactNode }) {
  return GLASS ? (
    <GlassView glassEffectStyle="regular" isInteractive colorScheme="dark" tintColor="rgba(10,10,10,0.55)" style={style}>
      {children}
    </GlassView>
  ) : (
    <View style={[style, styles.fallback]}>{children}</View>
  );
}

/** Floating glass capsule, icons only: the four main places and "+" (add a wish) in the middle. */
export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  // Same placement as the other floating pills: tucked into the home-indicator area on iOS,
  // clearly above the gesture bar on Android.
  const bottom = Platform.OS === 'ios' ? Math.max(insets.bottom - 6, 12) : insets.bottom + 12;

  const add = (
    <Pressable
      key="add"
      onPress={() => {
        haptic.select();
        router.push('/add');
      }}
      accessibilityRole="button"
      accessibilityLabel="Ajouter une envie"
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}>
      <Icon name={Icons.plus} size={23} color={Colors.text2} weight="medium" />
    </Pressable>
  );

  const tabs = state.routes.map((route, i) => {
    const tab = TABS[route.name];
    if (!tab) return null;
    const focused = state.index === i;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={tab.label}
        onPress={() => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            haptic.select();
            navigateToTab(route.key);
          }
        }}
        style={styles.tab}>
        {route.name === 'profile' && user ? (
          <View style={[styles.avatarRing, focused && { borderColor: Colors.text }]}>
            <Avatar uri={user.image} name={user.name} size={24} />
          </View>
        ) : (
          <Icon
            name={focused ? tab.active : tab.icon}
            size={21}
            color={focused ? Colors.text : Colors.text3}
            weight={focused ? 'semibold' : 'regular'}
          />
        )}
      </Pressable>
    );
  });
  tabs.splice(ADD_AFTER, 0, add);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.shadow}>
        <Glass style={styles.capsule}>{tabs}</Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  shadow: {
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  capsule: {
    height: HEIGHT,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  fallback: {
    backgroundColor: Colors.elevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
  },
  tab: {
    width: 56,
    height: HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: 'transparent',
    padding: 1.5,
  },
});
