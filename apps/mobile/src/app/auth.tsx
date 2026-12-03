import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

/**
 * envly://auth?token=…&state=… — end of the browser sign-in. iOS hands it to the auth session directly;
 * Android sometimes opens the app with it instead, so finish the sign-in here.
 * On success the signed-out guard drops this screen and the user lands home by itself; it never
 * navigates to "/" itself (while signed out that would bounce back here in a loop).
 */
export default function AuthCallback() {
  const { token, state } = useLocalSearchParams<{ token?: string; state?: string }>();
  const { completeBrowserSignIn } = useAuth();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token || !state) {
      router.replace('/sign-in');
      return;
    }
    void completeBrowserSignIn(token, state)
      .catch(() => false)
      .then((ok) => {
        if (!ok) router.replace('/sign-in');
      });
  }, [token, state, completeBrowserSignIn]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg }}>
      <ActivityIndicator color={Colors.text2} />
    </View>
  );
}
