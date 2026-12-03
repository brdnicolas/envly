import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

/**
 * envly://auth?token=…&state=… — end of the browser sign-in. iOS hands it to the auth session directly;
 * Android sometimes opens the app with it instead, so finish the sign-in here, then go home.
 */
export default function AuthCallback() {
  const { token, state } = useLocalSearchParams<{ token?: string; state?: string }>();
  const { completeBrowserSignIn } = useAuth();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void completeBrowserSignIn(token, state)
      .catch(() => false)
      .finally(() => router.replace('/'));
  }, [token, state, completeBrowserSignIn]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg }}>
      <ActivityIndicator color={Colors.text2} />
    </View>
  );
}
