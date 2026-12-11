import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons } from '@/components/icon';
import { NavBar } from '@/components/nav-bar';
import { Avatar, Button, Skeleton, Txt, keyboardDoneProps } from '@/components/primitives';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Colors, Radius, Space, Type } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { setFollowing, shareMyProfile } from '@/lib/social';
import type { Friend, FriendsHome, UserSearchResult } from '@/lib/types';

const ACCENT = Colors.text; // black-and-white look (colour is kept for Secret Santa)

const openProfile = (p: { id: string; name: string | null; image: string | null }) => {
  haptic.select();
  Keyboard.dismiss();
  router.push({ pathname: '/user/[id]', params: { id: p.id, name: p.name ?? '', image: p.image ?? '' } });
};

/** "Recherche": a search bar to find anyone by name, and the people I follow one tap away. */
export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { data, loading, refreshing, refresh } = useApi<FriendsHome>('/api/friends');
  const people = data?.people ?? [];

  const [q, setQ] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const term = q.trim();
  const searchMode = term.length >= 2;

  // Debounced search: one request per pause in typing.
  useEffect(() => {
    if (term.length < 2) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setSearching(true);
      api<UserSearchResult[]>(`/api/users/search?q=${encodeURIComponent(term)}`)
        .then((r) => !cancelled && setResults(r))
        .catch(() => {})
        .finally(() => !cancelled && setSearching(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [term]);

  async function toggle(u: UserSearchResult) {
    haptic.select();
    const follow = !u.isFollowing;
    setResults((rs) => rs.map((r) => (r.id === u.id ? { ...r, isFollowing: follow } : r)));
    try {
      await setFollowing(u.id, follow);
      if (follow) haptic.success();
    } catch (e) {
      setResults((rs) => rs.map((r) => (r.id === u.id ? { ...r, isFollowing: !follow } : r)));
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar back={false} title="Recherche" />
      <View style={styles.searchWrap}>
        <View style={styles.search}>
          <Icon name={Icons.search} size={16} color={Colors.text3} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Rechercher un ami"
            placeholderTextColor={Colors.text3}
            selectionColor={Colors.text}
            cursorColor={Colors.text}
            keyboardAppearance="dark"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={[Type.body, styles.input]}
            {...keyboardDoneProps}
          />
          {searching ? (
            <ActivityIndicator size="small" color={Colors.text3} />
          ) : q ? (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Effacer">
              <Icon name={Icons.close} size={14} color={Colors.text3} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE }}
        refreshControl={searchMode ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}>
        {searchMode ? (
          <>
            {results.map((u) => (
              <Pressable key={u.id} onPress={() => openProfile(u)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.card }]}>
                <Avatar uri={u.image} name={u.name} size={44} />
                <Txt variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
                  {u.name ?? 'Utilisateur'}
                </Txt>
                <Button
                  title={u.isFollowing ? 'Abonné' : 'Suivre'}
                  size="sm"
                  variant={u.isFollowing ? 'secondary' : 'primary'}
                  onPress={() => void toggle(u)}
                />
              </Pressable>
            ))}
            {!searching && results.length === 0 && (
              <Txt variant="subhead" color="text3" center style={{ padding: Space.xl }}>
                Personne ne correspond à « {term} ».
              </Txt>
            )}
          </>
        ) : (
          <>
            <Txt variant="headline" style={styles.section}>
              Vos amis
            </Txt>
            {loading ? (
              <View style={{ paddingHorizontal: Space.lg, gap: Space.md }}>
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} style={{ height: 52, borderRadius: Radius.md }} />
                ))}
              </View>
            ) : people.length === 0 ? (
              <Txt variant="subhead" color="text3" style={{ paddingHorizontal: Space.lg }}>
                Vous ne suivez encore personne. Cherchez vos amis par leur nom ou leur e-mail.
              </Txt>
            ) : (
              people.map((p) => <FriendRow key={p.id} friend={p} />)
            )}
          </>
        )}

        {/* Friends who aren't on Envly yet */}
        <Pressable onPress={() => void shareMyProfile(user?.slug)} style={({ pressed }) => [styles.invite, pressed && { opacity: 0.7 }]}>
          <View style={styles.inviteIcon}>
            <Icon name={Icons.share} size={16} color={Colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="bodyMedium">Inviter des amis</Txt>
            <Txt variant="footnote" color="text2">
              Envoyez-leur le lien de votre profil.
            </Txt>
          </View>
          <Icon name={Icons.chevronRight} size={13} color={Colors.text3} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

function FriendRow({ friend: p }: { friend: Friend }) {
  const sub = p.lastAddedAt
    ? `${p.wishCount} envie${p.wishCount > 1 ? 's' : ''} · ajout ${timeAgo(p.lastAddedAt)}`
    : `${p.wishCount} envie${p.wishCount > 1 ? 's' : ''}`;
  return (
    <Pressable onPress={() => openProfile(p)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.card }]}>
      <View style={[styles.ring, p.hasNew && { borderColor: ACCENT }]}>
        <Avatar uri={p.image} name={p.name} size={44} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="bodyMedium" numberOfLines={1}>
          {p.name ?? 'Utilisateur'}
        </Txt>
        <Txt variant="footnote" color={p.hasNew ? 'text2' : 'text3'} numberOfLines={1}>
          {sub}
        </Txt>
      </View>
      <Icon name={Icons.chevronRight} size={13} color={Colors.text3} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  searchWrap: { paddingHorizontal: Space.lg, paddingBottom: Space.md },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    height: 44,
    paddingHorizontal: Space.md,
    borderRadius: Radius.pill,
    backgroundColor: Colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  input: { flex: 1, color: Colors.text, paddingVertical: 0 },
  section: { paddingHorizontal: Space.lg, paddingTop: Space.sm, paddingBottom: Space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.sm },
  ring: { borderRadius: 26, borderWidth: 2, borderColor: 'transparent', padding: 1 },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    marginHorizontal: Space.lg,
    marginTop: Space.xl,
    padding: Space.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  inviteIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.muted },
});
