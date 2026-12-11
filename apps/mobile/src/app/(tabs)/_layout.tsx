import { Tabs } from 'expo-router/tabs';

import { FloatingTabBar } from '@/components/tab-bar';
import { Colors } from '@/constants/theme';

/** The four main places, one tap away from anywhere in the app's first level. */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: Colors.bg }, animation: 'fade' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="friends" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
