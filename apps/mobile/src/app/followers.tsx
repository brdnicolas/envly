import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, Segmented, Txt } from '@/components/primitives';
import { Sheet, useSheet, SheetScrollView } from '@/components/sheet';
import { Colors, Space } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { errorMessage } from '@/lib/api';
import { firstName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { openOptions } from '@/lib/options';
import { removeFollower, setFollowing } from '@/lib/social';

type Tab = 'followers' | 'following';
type Person = { id: string; name: string | null; image: string | null; slug: string | null; isFollowing: boolean };

/** Bottom sheet: my followers (with "Retirer") and the people I follow (with "Ne plus suivre"). */
function FollowersContent() {
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'following' ? 'following' : 'followers');
  const { data, mutate } = useApi<Person[]>(`/api/follows/me?tab=${tab}`);
  const [busy, setBusy] = useState<string | null>(null);
  const { close } = useSheet();

  const drop = (id: string) => mutate((data ?? []).filter((p) => p.id !== id));

  async function run(p: Person, action: () => Promise<void>) {
    setBusy(p.id);
    try {
      await action();
      haptic.success();
      drop(p.id);
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function askRemove(p: Person) {
    const who = firstName(p.name) || 'Cette personne';
    openOptions(`Retirer ${who} de vos abonnés ? Elle n’en sera pas avertie.`, [
      { label: 'Retirer', destructive: true, onPress: () => void run(p, () => removeFollower(p.id)) },
    ]);
  }

  function askUnfollow(p: Person) {
    const who = firstName(p.name) || 'cette personne';
    openOptions(`Ne plus suivre ${who} ?`, [
      { label: 'Ne plus suivre', destructive: true, onPress: () => void run(p, () => setFollowing(p.id, false)) },
    ]);
  }

  const openProfile = (p: Person) =>
    close(() => router.push({ pathname: '/user/[id]', params: { id: p.id, name: p.name ?? '', image: p.image ?? '' } }));

  return (
    <View style={{ paddingBottom: Space.lg }}>
      <View style={styles.head}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'followers', label: 'Abonnés' },
            { value: 'following', label: 'Abonnements' },
          ]}
        />
      </View>
      <SheetScrollView alwaysBounceVertical={false} style={{ maxHeight: 480 }}>
        {data?.length === 0 && (
          <Txt variant="subhead" color="text3" center style={{ padding: Space.xl }}>
            {tab === 'followers' ? 'Personne ne vous suit encore.' : 'Vous ne suivez personne pour le moment.'}
          </Txt>
        )}
        {data?.map((p) => (
          <View key={p.id} style={styles.row}>
            <Pressable
              onPress={() => openProfile(p)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.person, pressed && { opacity: 0.6 }]}>
              <Avatar uri={p.image} name={p.name} size={44} />
              <View style={{ flex: 1 }}>
                <Txt variant="bodyMedium" numberOfLines={1}>
                  {p.name ?? 'Utilisateur'}
                </Txt>
                {tab === 'followers' && p.isFollowing && (
                  <Txt variant="footnote" color="text3">
                    Ami
                  </Txt>
                )}
              </View>
            </Pressable>
            {tab === 'followers' ? (
              <Button title="Retirer" size="sm" variant="secondary" loading={busy === p.id} onPress={() => askRemove(p)} />
            ) : (
              <Button title="Abonné" size="sm" variant="secondary" loading={busy === p.id} onPress={() => askUnfollow(p)} />
            )}
          </View>
        ))}
      </SheetScrollView>
    </View>
  );
}

export default function FollowersSheet() {
  return (
    <Sheet maxHeight="85%">
      <FollowersContent />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: Space.lg, paddingTop: Space.sm, paddingBottom: Space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.md },
});
