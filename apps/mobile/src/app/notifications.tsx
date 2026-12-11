import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, SectionList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons } from '@/components/icon';
import { ACCENT, ACCENT_SOFT } from '@/components/onboarding';
import { NavBar } from '@/components/nav-bar';
import { Avatar, Button, Skeleton, Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { setFollowing } from '@/lib/social';
import type { AppNotification } from '@/lib/types';

/** Notifications, Instagram-style: who, what, and a tap to their profile or the list. */
export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { data, loading, refreshing, refresh, mutate } = useApi<AppNotification[]>('/api/notifications');
  const items = data ?? [];
  // Unread when the screen opened: highlighted here, while the badge on the home screen is cleared.
  const [fresh, setFresh] = useState<Set<string> | null>(null);
  if (fresh === null && data) setFresh(new Set(data.filter((n) => !n.read).map((n) => n.id)));

  // Opening the screen = seen.
  const markedRef = useRef(false);
  useEffect(() => {
    if (!data || !fresh?.size || markedRef.current) return;
    markedRef.current = true;
    mutate(data.map((n) => ({ ...n, read: true })));
    void api('/api/notifications', { method: 'PATCH', body: { all: true } }).catch(() => {});
  }, [data, fresh, mutate]);

  // Followed back from this screen: keep the button, as "Abonné".
  const [followedHere, setFollowedHere] = useState<Set<string>>(new Set());

  const update = (fn: (n: AppNotification) => AppNotification) => mutate(items.map(fn));

  async function followBack(n: AppNotification) {
    const id = n.actor?.id;
    if (!id) return;
    haptic.success();
    setFollowedHere((s) => new Set(s).add(id));
    update((x) => (x.actor?.id === id ? { ...x, following: true } : x));
    try {
      await setFollowing(id, true);
    } catch (e) {
      update((x) => (x.actor?.id === id ? { ...x, following: false } : x));
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function respond(n: AppNotification, accept: boolean) {
    const { collectionId, collaboratorId } = n.data;
    if (!collectionId || !collaboratorId) return;
    try {
      await api(`/api/collections/${collectionId}/collaborators/${collaboratorId}`, {
        method: 'PATCH',
        body: { status: accept ? 'ACCEPTED' : 'DECLINED' },
      });
      haptic.success();
      update((x) => (x.id === n.id ? { ...x, pending: false } : x));
      if (accept)
        router.push({
          pathname: '/collection/[id]',
          params: { id: collectionId, name: n.data.collectionName ?? '' },
        });
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  // Grouped like Instagram: what's new since the last visit, this week, earlier.
  const [openedAt] = useState(() => Date.now());
  const week = openedAt - 7 * 86_400_000;
  const sections = (() => {
    const groups: { title: string; data: AppNotification[] }[] = [
      { title: 'Nouveau', data: [] },
      { title: 'Cette semaine', data: [] },
      { title: 'Plus tôt', data: [] },
    ];
    for (const n of items) groups[fresh?.has(n.id) ? 0 : new Date(n.createdAt).getTime() > week ? 1 : 2].data.push(n);
    return groups.filter((g) => g.data.length > 0);
  })();

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar title="Notifications" />
      <SectionList
        sections={sections}
        keyExtractor={(n) => n.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + Space.x3, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}
        renderSectionHeader={({ section }) => (
          <Txt variant="headline" style={styles.section}>
            {section.title}
          </Txt>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={{ padding: Space.lg, gap: Space.lg }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                  <Skeleton style={{ width: 48, height: 48, borderRadius: 24 }} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Skeleton style={{ height: 12, width: '70%' }} />
                    <Skeleton style={{ height: 10, width: '35%' }} />
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Icon name={Icons.bell} size={30} color={ACCENT} />
              </View>
              <Txt variant="title2" center>
                Rien de neuf pour l’instant
              </Txt>
              <Txt variant="subhead" color="text2" center>
                Nouveaux abonnés, listes partagées avec vous, remerciements : tout arrivera ici.
              </Txt>
            </View>
          )
        }
        renderItem={({ item }) => (
          <Row
            n={item}
            fresh={!!fresh?.has(item.id)}
            followedHere={!!item.actor && followedHere.has(item.actor.id)}
            onFollowBack={followBack}
            onRespond={respond}
          />
        )}
      />
    </View>
  );
}

/** Small icon on the avatar telling what happened, like Instagram's activity tab. */
const KIND: Record<string, { icon: (typeof Icons)[keyof typeof Icons]; bg: string; fg: string }> = {
  NEW_FOLLOWER: { icon: Icons.personAdd, bg: Colors.text, fg: Colors.onPrimary },
  COLLABORATION_INVITE: { icon: Icons.listsFill, bg: Colors.text, fg: Colors.onPrimary },
  THANKS: { icon: Icons.gift, bg: Colors.text, fg: Colors.onPrimary },
};

function Row({
  n,
  fresh,
  followedHere,
  onFollowBack,
  onRespond,
}: {
  n: AppNotification;
  fresh: boolean;
  followedHere: boolean;
  onFollowBack: (n: AppNotification) => void;
  onRespond: (n: AppNotification, accept: boolean) => void;
}) {
  const d = n.data;
  const actor = n.actor;
  const name = actor?.name ?? d.followerName ?? d.invitedByName ?? d.fromName ?? 'Quelqu’un';

  let text: string;
  let open: (() => void) | null = actor
    ? () =>
        router.push({
          pathname: '/user/[id]',
          params: {
            id: actor.id,
            name: actor.name ?? '',
            image: actor.image ?? '',
          },
        })
    : null;
  if (n.type === 'NEW_FOLLOWER') text = 'a commencé à vous suivre.';
  else if (n.type === 'COLLABORATION_INVITE') {
    text = d.added
      ? `partage « ${d.collectionName} » avec vous${d.role === 'EDITOR' ? ' : vous pouvez y ajouter des envies' : ''}.`
      : `vous invite à collaborer sur « ${d.collectionName} ».`;
    if (d.collectionId && (d.added || !n.pending)) {
      const cid = d.collectionId;
      open = () =>
        router.push({
          pathname: '/collection/[id]',
          params: { id: cid, name: d.collectionName ?? '' },
        });
    }
  } else if (n.type === 'THANKS') text = `vous remercie pour « ${d.wishTitle} » 💛`;
  else return null;

  const kind = KIND[n.type];
  const showFollow = n.type === 'NEW_FOLLOWER' && actor && (!n.following || followedHere);

  return (
    <Pressable
      onPress={open ? () => (haptic.select(), open()) : undefined}
      disabled={!open}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.card }]}
      accessibilityRole={open ? 'button' : undefined}>
      {fresh && <View style={styles.dot} />}
      <View>
        <Avatar uri={actor?.image} name={name} size={48} />
        {kind && (
          <View style={[styles.badge, { backgroundColor: kind.bg }]}>
            <Icon name={kind.icon} size={10} color={kind.fg} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Txt variant="subhead" style={{ lineHeight: 20 }}>
          <Txt variant="subhead" style={{ fontFamily: Fonts.semibold }}>
            {name}
          </Txt>{' '}
          {text}{' '}
          <Txt variant="subhead" color="text3">
            {timeAgo(n.createdAt)}
          </Txt>
        </Txt>
        {n.type === 'THANKS' && d.message ? (
          <View style={styles.quote}>
            <Txt variant="footnote" color="text2" numberOfLines={3}>
              {d.message}
            </Txt>
          </View>
        ) : null}
        {n.pending && (
          <View style={{ flexDirection: 'row', gap: Space.sm }}>
            <Button title="Accepter" size="sm" onPress={() => onRespond(n, true)} style={{ flex: 1 }} />
            <Button title="Refuser" size="sm" variant="secondary" onPress={() => onRespond(n, false)} style={{ flex: 1 }} />
          </View>
        )}
      </View>
      {showFollow &&
        (n.following ? (
          <Button title="Abonné" size="sm" variant="secondary" onPress={() => {}} style={styles.follow} />
        ) : (
          <Button title="Suivre" size="sm" onPress={() => onFollowBack(n)} style={styles.follow} />
        ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: Space.lg, paddingTop: Space.xl, paddingBottom: Space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: 10,
  },
  dot: { position: 'absolute', left: 5, top: '50%', marginTop: -3, width: 6, height: 6, borderRadius: 3, backgroundColor: ACCENT },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.bg,
  },
  quote: {
    alignSelf: 'flex-start',
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.md,
    borderTopLeftRadius: 4,
    backgroundColor: Colors.card,
  },
  follow: { minWidth: 92 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Space.md, paddingHorizontal: Space.x4, paddingBottom: 80 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_SOFT,
    marginBottom: Space.sm,
  },
});
