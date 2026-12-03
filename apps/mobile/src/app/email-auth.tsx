import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, type TextInputInstance, View } from 'react-native';

import { Button, ErrorText, Field, Txt } from '@/components/primitives';
import { Sheet } from '@/components/sheet';
import { Colors, Space } from '@/constants/theme';
import { API_URL, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';

/**
 * Email sign-up / sign-in in the app's own form (no browser). Once the session is stored,
 * the signed-out guard closes this sheet and the user lands home.
 */
function EmailAuthContent() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const { signInWithEmail, signUpWithEmail } = useAuth();
  const [mode, setMode] = useState<'signup' | 'signin'>(params.mode === 'signin' ? 'signin' : 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const signup = mode === 'signup';
  const ready = (!signup || name.trim()) && email.trim() && password.length >= (signup ? 8 : 1);

  async function submit() {
    if (!ready || loading) return;
    setLoading(true);
    setError(null);
    try {
      if (signup) await signUpWithEmail(name, email, password);
      else await signInWithEmail(email, password);
      haptic.success();
    } catch (e) {
      setError(errorMessage(e));
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={{ gap: Space.xs }}>
        <Txt variant="title2">{signup ? 'Créer un compte' : 'Se connecter'}</Txt>
        <Txt variant="subhead" color="text2">
          {signup ? 'Gratuit, sans publicité. Il ne faut que quelques secondes.' : 'Content de vous revoir 👋'}
        </Txt>
      </View>

      {signup && (
        <Field
          label="Prénom"
          value={name}
          onChangeText={setName}
          placeholder="Camille"
          autoComplete="given-name"
          textContentType="givenName"
          autoFocus
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
        />
      )}
      <Field
        ref={emailRef}
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        placeholder="vous@exemple.fr"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        autoFocus={!signup}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        ref={passwordRef}
        label="Mot de passe"
        value={password}
        onChangeText={setPassword}
        placeholder={signup ? '8 caractères minimum' : 'Votre mot de passe'}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={signup ? 'new-password' : 'current-password'}
        textContentType={signup ? 'newPassword' : 'password'}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      {!signup && (
        <Pressable
          onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/forgot-password`)}
          hitSlop={8}
          style={{ alignSelf: 'flex-start' }}>
          <Txt variant="footnote" color="text2" style={{ textDecorationLine: 'underline' }}>
            Mot de passe oublié ?
          </Txt>
        </Pressable>
      )}

      <ErrorText message={error} />
      <Button title={signup ? 'Créer mon compte' : 'Se connecter'} onPress={() => void submit()} loading={loading} disabled={!ready} />

      <Pressable
        onPress={() => {
          setMode(signup ? 'signin' : 'signup');
          setError(null);
        }}
        hitSlop={8}
        style={{ alignSelf: 'center' }}>
        <Txt variant="footnote" color="text2">
          {signup ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
          <Txt variant="footnote" style={{ color: Colors.text, textDecorationLine: 'underline' }}>
            {signup ? 'Se connecter' : 'Créer un compte'}
          </Txt>
        </Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Space.xl, paddingTop: Space.md, paddingBottom: Space.md, gap: Space.lg },
});

export default function EmailAuthScreen() {
  return (
    <Sheet>
      <EmailAuthContent />
    </Sheet>
  );
}
