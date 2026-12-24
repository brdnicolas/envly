import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Avatar, Field, Segmented, Txt } from '@/components/primitives';
import { Sheet, SheetScrollView } from '@/components/sheet';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { invalidate, useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import type { CollectionDetail, Collaborator, Person, ShareRole } from '@/lib/types';

export const ROLE_LABEL: Record<ShareRole, string> = { VIEWER: 'Peut voir', EDITOR: 'Peut ajouter' };
const ROLE_HINT: Record<ShareRole, string> = {
  VIEWER: 'Voit la liste, même privée, et peut réserver.',
  EDITOR: 'Voit la liste et peut y ajouter des envies.',
};
const ROLES: ShareRole[] = ['VIEWER', 'EDITOR'];

/**
 * Who has access to a list, and what they can do (Google Docs-like, two rights only):
 * - "Personnes ayant accès": me (owner) + each person, tap their right to change it or remove them.
 * - "Ajouter des amis": pick the right once, then "Ajouter" next to a friend.
 */
function MembersContent() {
  const { collectionId } = useLocalSearchParams<{ collectionId: string }>();
  const path = `/api/collections/${collectionId}/collaborators`;
  const { user } = useAuth();
  const { data: collection } = useApi<CollectionDetail>(`/api/collections/${collectionId}`);
  const { data: shares, mutate } = useApi<Collaborator[]>(path);
  const { data: following } = useApi<Person[]>('/api/follows/me?tab=following');
  const { data: followers } = useApi<Person[]>('/api/follows/me?tab=followers');
  const [query, setQuery] = useState('');
  const [newRole, setNewRole] = useState<ShareRole>('VIEWER');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const members = useMemo(() => (shares ?? []).filter((s) => s.status === 'ACCEPTED'), [shares]);
  const memberIds = useMemo(() => new Set(members.map((m) => m.userId)), [members]);
  const candidates = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of [...(following ?? []), ...(followers ?? [])]) if (!memberIds.has(p.id)) m.set(p.id, p);
    const q = query.trim().toLowerCase();
    return [...m.values()].filter((p) => !q || p.name?.toLowerCase().includes(q));
  }, [following, followers, memberIds, query]);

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

  const share = (userId: string, role: ShareRole) =>
    run(userId, async () => {
      const s = await api<Collaborator>(path, { method: 'POST', body: { userId, role } });
      mutate([...(shares ?? []).filter((x) => x.userId !== userId), s]);
    });

  const remove = (s: Collaborator) =>
    run(s.userId, async () => {
      await api(`${path}/${s.id}`, { method: 'DELETE' });
      mutate((shares ?? []).filter((x) => x.id !== s.id));
      setOpen(null);
    });

  const owner = collection?.user ?? user;

  return (
    <SheetScrollView
      alwaysBounceVertical={false}
      style={{ maxHeight: 620 }}
      contentContainerStyle={{ paddingBottom: Space.lg }}
      keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <Txt variant="title2" numberOfLines={1}>
          Partager « {collection?.name ?? 'la liste'} »
        </Txt>
      </View>

      {/* People with access */}
      <Txt variant="footnote" color="text3" style={styles.section}>
        PERSONNES AYANT ACCÈS
      </Txt>
      <View style={styles.row}>
        <Avatar uri={owner?.image} name={owner?.name} size={40} />
        <Txt variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
          {owner?.name ?? 'Vous'} (vous)
        </Txt>
        <Txt variant="footnote" color="text3">
          Propriétaire
        </Txt>
      </View>
      {members.map((m) => {
        const expanded = open === m.id;
        return (
          <View key={m.id}>
            <View style={styles.row}>
              <Avatar uri={m.user.image} name={m.user.name} size={40} />
              <Txt variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
                {m.user.name ?? 'Utilisateur'}
              </Txt>
              {busy === m.userId ? (
                <ActivityIndicator size="small" color={Colors.text2} />
              ) : (
                <Pressable
                  onPress={() => {
                    haptic.select();
                    setOpen(expanded ? null : m.id);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.user.name} : ${ROLE_LABEL[m.role]}. Modifier`}
                  style={styles.roleBtn}>
                  <Txt variant="footnote" style={{ fontFamily: Fonts.medium }}>
                    {ROLE_LABEL[m.role]}
                  </Txt>
                  <Icon name={Icons.chevronDown} size={11} color={Colors.text2} />
                </Pressable>
              )}
            </View>
            {expanded && (
              <View style={styles.panel}>
                {ROLES.map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => {
                      setOpen(null);
                      if (r !== m.role) void share(m.userId, r);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: m.role === r }}
                    style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt variant="callout" style={{ fontFamily: Fonts.medium }}>
                        {ROLE_LABEL[r]}
                      </Txt>
                      <Txt variant="footnote" color="text2">
                        {ROLE_HINT[r]}
                      </Txt>
                    </View>
                    {m.role === r && <Icon name={Icons.check} size={16} color={Colors.text} weight="semibold" />}
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => void remove(m)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
                  <Txt variant="callout" style={{ color: Colors.danger, fontFamily: Fonts.medium }}>
                    Retirer l’accès
                  </Txt>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}

      {/* Add friends */}
      <Txt variant="footnote" color="text3" style={[styles.section, { marginTop: Space.lg }]}>
        AJOUTER DES AMIS
      </Txt>
      <View style={{ paddingHorizontal: Space.lg, gap: Space.sm }}>
        <Segmented value={newRole} onChange={setNewRole} options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
        <Txt variant="footnote" color="text2">
          {ROLE_HINT[newRole]}
        </Txt>
        <Field value={query} onChangeText={setQuery} placeholder="Rechercher un ami" autoCorrect={false} />
      </View>
      {!following || !followers || !shares ? (
        <ActivityIndicator color={Colors.text2} style={{ padding: Space.xl }} />
      ) : candidates.length === 0 ? (
        <Txt variant="subhead" color="text3" center style={{ padding: Space.xl }}>
          {query ? 'Aucun résultat.' : memberIds.size ? 'Tous vos amis ont déjà accès.' : 'Ajoutez des amis pour partager vos listes.'}
        </Txt>
      ) : (
        candidates.map((p) => (
          <View key={p.id} style={styles.row}>
            <Avatar uri={p.image} name={p.name} size={40} />
            <Txt variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
              {p.name ?? 'Utilisateur'}
            </Txt>
            <Pressable
              onPress={() => void share(p.id, newRole)}
              disabled={busy === p.id}
              accessibilityRole="button"
              accessibilityLabel={`Ajouter ${p.name} (${ROLE_LABEL[newRole]})`}
              style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}>
              {busy === p.id ? (
                <ActivityIndicator size="small" color={Colors.bg} />
              ) : (
                <Txt variant="footnote" style={{ color: Colors.bg, fontFamily: Fonts.semibold }}>
                  Ajouter
                </Txt>
              )}
            </Pressable>
          </View>
        ))
      )}
    </SheetScrollView>
  );
}

export default function CollectionMembersSheet() {
  return (
    <Sheet maxHeight="90%">
      <MembersContent />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: Space.lg, paddingTop: Space.sm, paddingBottom: Space.lg },
  section: { paddingHorizontal: Space.lg, paddingBottom: Space.xs, letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.sm },
  roleBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  panel: { marginHorizontal: Space.lg, marginBottom: Space.sm, borderRadius: Radius.lg, backgroundColor: Colors.card, overflow: 'hidden' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  addBtn: {
    height: 32,
    minWidth: 80,
    paddingHorizontal: Space.md,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.text,
  },
});
