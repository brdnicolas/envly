import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Avatar, Field, Txt } from '@/components/primitives';
import { Sheet } from '@/components/sheet';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { invalidate, useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { openOptions } from '@/lib/options';
import type { Collaborator, Person, ShareRole } from '@/lib/types';

const ROLE_LABEL: Record<ShareRole, string> = { EDITOR: 'Peut ajouter', VIEWER: 'Lecture seule' };

/**
 * Share a list with friends: "Peut ajouter" (they add wishes too) or "Lecture seule"
 * (they see it, even private, and can reserve). Friends = people I follow or who follow me.
 */
function MembersContent() {
  const { collectionId } = useLocalSearchParams<{ collectionId: string }>();
  const path = `/api/collections/${collectionId}/collaborators`;
  const { data: shares, mutate } = useApi<Collaborator[]>(path);
  const { data: following } = useApi<Person[]>('/api/follows/me?tab=following');
  const { data: followers } = useApi<Person[]>('/api/follows/me?tab=followers');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const byUser = useMemo(() => new Map((shares ?? []).filter((s) => s.status !== 'DECLINED').map((s) => [s.userId, s])), [shares]);
  const friends = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of [...(following ?? []), ...(followers ?? [])]) m.set(p.id, p);
    const q = query.trim().toLowerCase();
    return [...m.values()]
      .filter((p) => !q || p.name?.toLowerCase().includes(q))
      .sort((a, b) => Number(byUser.has(b.id)) - Number(byUser.has(a.id)));
  }, [following, followers, query, byUser]);
  const loading = !shares || !following || !followers;

  async function run(userId: string, action: () => Promise<void>) {
    setBusy(userId);
    try {
      await action();
      haptic.success();
      invalidate(`/api/collections/${collectionId}`);
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const share = (p: Person, role: ShareRole) =>
    run(p.id, async () => {
      const s = await api<Collaborator>(path, { method: 'POST', body: { userId: p.id, role } });
      mutate([...(shares ?? []).filter((x) => x.userId !== p.id), s]);
    });

  const remove = (s: Collaborator) =>
    run(s.userId, async () => {
      await api(`${path}/${s.id}`, { method: 'DELETE' });
      mutate((shares ?? []).filter((x) => x.id !== s.id));
    });

  function choose(p: Person) {
    const current = byUser.get(p.id);
    const mark = (r: ShareRole) => (current?.status === 'ACCEPTED' && current.role === r ? ' ✓' : '');
    openOptions(p.name ?? 'Partager', [
      { label: `Peut ajouter des envies${mark('EDITOR')}`, onPress: () => void share(p, 'EDITOR') },
      { label: `Lecture seule${mark('VIEWER')}`, onPress: () => void share(p, 'VIEWER') },
      ...(current ? [{ label: 'Retirer l’accès', destructive: true, onPress: () => void remove(current) }] : []),
    ]);
  }

  return (
    <View style={{ paddingBottom: Space.lg }}>
      <View style={styles.head}>
        <Txt variant="title2">Partager avec des amis</Txt>
        <Txt variant="footnote" color="text2">
          « Peut ajouter » : ils ajoutent aussi des envies. « Lecture seule » : ils voient la liste, même privée, et peuvent réserver.
        </Txt>
        <Field value={query} onChangeText={setQuery} placeholder="Rechercher un ami" autoCorrect={false} />
      </View>
      <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled">
        {loading ? (
          <ActivityIndicator color={Colors.text2} style={{ padding: Space.xl }} />
        ) : friends.length === 0 ? (
          <Txt variant="subhead" color="text3" center style={{ padding: Space.xl }}>
            {query ? 'Aucun résultat.' : 'Ajoutez des amis pour partager vos listes.'}
          </Txt>
        ) : (
          friends.map((p) => {
            const s = byUser.get(p.id);
            return (
              <View key={p.id} style={styles.row}>
                <Avatar uri={p.image} name={p.name} size={40} />
                <Txt variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
                  {p.name ?? 'Utilisateur'}
                </Txt>
                <Pressable
                  onPress={() => choose(p)}
                  disabled={busy === p.id}
                  accessibilityRole="button"
                  accessibilityLabel={s ? `Accès de ${p.name} : ${ROLE_LABEL[s.role]}` : `Partager avec ${p.name}`}
                  style={({ pressed }) => [styles.pill, s && styles.pillOn, pressed && { opacity: 0.7 }]}>
                  {busy === p.id ? (
                    <ActivityIndicator size="small" color={Colors.text2} />
                  ) : (
                    <>
                      {!s && <Icon name={Icons.plus} size={13} color={Colors.text} />}
                      <Txt variant="footnote" style={{ fontFamily: Fonts.medium }}>
                        {s ? (s.status === 'PENDING' ? 'En attente' : ROLE_LABEL[s.role]) : 'Partager'}
                      </Txt>
                      {s && <Icon name={Icons.chevronDown} size={11} color={Colors.text2} />}
                    </>
                  )}
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

export default function CollectionMembersSheet() {
  return (
    <Sheet maxHeight="85%">
      <MembersContent />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: Space.lg, paddingTop: Space.sm, paddingBottom: Space.md, gap: Space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    minWidth: 88,
    justifyContent: 'center',
    paddingHorizontal: Space.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pillOn: { backgroundColor: Colors.card },
});
