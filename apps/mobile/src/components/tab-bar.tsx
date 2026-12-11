import type { BottomTabBarProps } from 'expo-router/tabs';
import { router } from 'expo-router';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons, type IconName } from '@/components/icon';
import { Avatar, Txt } from '@/components/primitives';
import { Colors, Fonts, Radius } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';

const HEIGHT = 58;
const GLASS = isLiquidGlassAvailable();

/** Room to leave under scrolling content in a tab so its last item clears the floating bar. */
export const TAB_BAR_SPACE = HEIGHT + 24;

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: 'Listes', icon: Icons.lists, active: Icons.listsFill },
  friends: { label: 'Amis', icon: Icons.people, active: Icons.peopleFill },
  discover: { label: 'Idées', icon: Icons.sparkles, active: Icons.sparkles },
  profile: { label: 'Profil', icon: Icons.person, active: Icons.person },
};

function Glass({ style, children }: { style: object; children: ReactNode }) {
  return GLASS ? (
    <GlassView glassEffectStyle="regular" isInteractive colorScheme="dark" tintColor="rgba(10,10,10,0.55)" style={style}>
      {children}
    </GlassView>
  ) : (
    <View style={[style, styles.fallback]}>{children}</View>
  );
}

/** Floating glass capsule with the four main places, plus a round "+" to add a wish from anywhere. */
export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  // Same placement as the other floating pills: tucked into the home-indicator area on iOS,
  // clearly above the gesture bar on Android.
  const bottom = Platform.OS === 'ios' ? Math.max(insets.bottom - 6, 12) : insets.bottom + 12;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.shadow}>
        <Glass style={styles.capsule}>
          {state.routes.map((route, i) => {
            const tab = TABS[route.name];
            if (!tab) return null;
            const focused = state.index === i;
            const color = focused ? Colors.text : Colors.text3;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tab.label}
                onPress={() => {
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) {
                    haptic.select();
                    navigateToTab(route.key);
                  }
                }}
                style={styles.tab}>
                {route.name === 'profile' && user ? (
                  <View style={[styles.avatarRing, focused && { borderColor: Colors.text }]}>
                    <Avatar uri={user.image} name={user.name} size={22} />
                  </View>
                ) : (
                  <Icon name={focused ? tab.active : tab.icon} size={20} color={color} weight={focused ? 'semibold' : 'regular'} />
                )}
                <Txt style={[styles.label, { color }]}>{tab.label}</Txt>
              </Pressable>
            );
          })}
        </Glass>
      </View>

      <Pressable
        onPress={() => {
          haptic.select();
          router.push('/add');
        }}
        accessibilityRole="button"
        accessibilityLabel="Ajouter une envie"
        style={({ pressed }) => [styles.shadow, pressed && { transform: [{ scale: 0.94 }] }]}>
        <View style={styles.add}>
          <Icon name={Icons.plus} size={24} color={Colors.bg} weight="semibold" />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  shadow: { shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  capsule: { height: HEIGHT, borderRadius: Radius.pill, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  fallback: { backgroundColor: Colors.elevated, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.borderStrong },
  tab: { width: 66, height: HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: Fonts.medium, fontSize: 11, lineHeight: 13 },
  avatarRing: { borderRadius: 13, borderWidth: 1.5, borderColor: 'transparent', padding: 1 },
  add: { width: HEIGHT, height: HEIGHT, borderRadius: HEIGHT / 2, backgroundColor: Colors.text, alignItems: 'center', justifyContent: 'center' },
});
