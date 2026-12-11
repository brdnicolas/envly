import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons } from '@/components/icon';
import { NavBar } from '@/components/nav-bar';
import { Avatar, Button, Chip, EmptyState, Skeleton, Txt } from '@/components/primitives';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { AFFILIATE_DISCLOSURE } from '@/lib/affiliate-disclosure';
import { formatPrice } from '@/lib/api';
import { domainOf, firstName, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { thumb } from '@/lib/image';
import type { FeedItem, FriendsHome, MixedFeed, UpcomingEvent } from '@/lib/types';

const GAP = 10;
const GOLD = '#E8C872';

const openProfile = (p: { id: string; name: string | null; image: string | null }) => {
  haptic.select();
  router.push({ pathname: '/user/[id]', params: { id: p.id, name: p.name ?? '', image: p.image ?? '' } });
};

/**
 * "Découvrir": one feed. My friends' latest wishes (with their name) mixed with popular gift ideas
 * from everyone else. Filters: friends only, and budget. Friends' birthdays coming up on top.
 */
export default function FeedScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [budget, setBudget] = useState<string | null>(null);
  const query = [friendsOnly && 'scope=friends', budget && `budget=${budget}`].filter(Boolean).join('&');
  const { data, error, refreshing, refresh } = useApi<MixedFeed>(`/api/feed${query ? `?${query}` : ''}`);
  const { data: friends } = useApi<FriendsHome>('/api/friends');
  const upcoming = friends?.upcoming ?? [];
  const tileWidth = (width - Space.lg * 2 - GAP) / 2;
  const items = data?.items ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar back={false} title="Découvrir" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE, gap: Space.lg }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}>
        {upcoming.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.upcoming}>
            {upcoming.map((e) => (
              <UpcomingChip key={`${e.kind}-${e.collection?.id ?? e.user.id}`} event={e} />
            ))}
          </ScrollView>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="Tout" selected={!friendsOnly} onPress={() => setFriendsOnly(false)} />
          <Chip label="Amis" selected={friendsOnly} onPress={() => setFriendsOnly(true)} />
          <View style={styles.chipSep} />
          {(data?.budgets ?? []).map((b) => (
            <Chip key={b.key} label={b.label} selected={budget === b.key} onPress={() => setBudget(budget === b.key ? null : b.key)} />
          ))}
        </ScrollView>

        {!data && !error ? (
          <View style={styles.masonry}>
            {[0, 1].map((c) => (
              <View key={c} style={{ width: tileWidth, gap: GAP }}>
                <Skeleton style={{ height: c ? 180 : 240, borderRadius: Radius.lg }} />
                <Skeleton style={{ height: c ? 240 : 180, borderRadius: Radius.lg }} />
              </View>
            ))}
          </View>
        ) : error ? (
          <EmptyState icon={Icons.sparkles} title="Impossible de charger" message={error} />
        ) : items.length === 0 ? (
          friendsOnly && !data?.hasFriends ? (
            <EmptyState
              icon={Icons.people}
              title="Les envies de vos proches"
              message="Suivez vos amis pour voir ici ce qu’ils ajoutent à leurs listes."
              action={<Button title="Trouver des amis" icon={Icons.search} size="md" onPress={() => router.navigate('/friends')} />}
            />
          ) : (
            <EmptyState
              icon={Icons.sparkles}
              title="Rien pour l’instant"
              message={friendsOnly ? 'Vos amis n’ont rien ajouté dans ce budget.' : 'De nouvelles idées arrivent chaque jour.'}
            />
          )
        ) : (
          <Masonry items={items} tileWidth={tileWidth} />
        )}
        <Txt variant="micro" color="text3" center style={{ paddingHorizontal: Space.xl }}>
          {AFFILIATE_DISCLOSURE}
        </Txt>
      </ScrollView>
    </View>
  );
}

function UpcomingChip({ event: e }: { event: UpcomingEvent }) {
  const when = e.days === 0 ? 'aujourd’hui' : e.days === 1 ? 'demain' : `dans ${e.days} j`;
  const open = () =>
    e.collection ? router.push({ pathname: '/collection/[id]', params: { id: e.collection.id, name: e.collection.name } }) : openProfile(e.user);
  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.upcomingChip, pressed && { opacity: 0.8 }]}>
      <Avatar uri={e.user.image} name={e.user.name} size={30} />
      <View>
        <Txt variant="footnote" style={{ fontFamily: Fonts.medium, color: Colors.text }} numberOfLines={1}>
          {e.kind === 'birthday' ? `🎂 ${firstName(e.user.name) || 'Un ami'}` : `🎁 ${e.collection?.name}`}
        </Txt>
        <Txt variant="micro" style={{ color: e.days <= 14 ? GOLD : Colors.text3 }}>
          {when}
        </Txt>
      </View>
    </Pressable>
  );
}

const ratioOf = (it: FeedItem) => (it.imageWidth && it.imageHeight ? Math.min(Math.max(it.imageWidth / it.imageHeight, 0.6), 1.6) : 1);

/** Two columns, each tile goes to the shorter one (heights known up front from the stored photo sizes). */
function Masonry({ items, tileWidth }: { items: FeedItem[]; tileWidth: number }) {
  const cols: FeedItem[][] = [[], []];
  const heights = [0, 0];
  for (const it of items) {
    const h = (it.imageUrl ? tileWidth / ratioOf(it) : (tileWidth * 3) / 4) + 74;
    const i = heights[0] <= heights[1] ? 0 : 1;
    cols[i].push(it);
    heights[i] += h + GAP;
  }
  return (
    <View style={styles.masonry}>
      {cols.map((col, i) => (
        <View key={i} style={{ width: tileWidth, gap: GAP }}>
          {col.map((it) => (
            <Tile key={`${it.kind}-${it.id}`} item={it} width={tileWidth} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Tile({ item: it, width }: { item: FeedItem; width: number }) {
  const price = formatPrice(it.price);
  const open = () => {
    if (it.kind === 'friend') {
      router.push({ pathname: '/collection/[id]', params: { id: it.collection.id, name: it.collection.name } });
    } else {
      // An idea: add it to one of my lists.
      router.push({
        pathname: '/discover-add',
        params: {
          title: it.title,
          ...(it.url && { url: it.url }),
          ...(it.imageUrl && { imageUrl: it.imageUrl }),
          ...(it.price != null && { price: String(it.price) }),
        },
      });
    }
  };
  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <View style={{ width, height: it.imageUrl ? width / ratioOf(it) : (width * 3) / 4, backgroundColor: it.imageUrl ? '#FFFFFF' : Colors.muted }}>
        {it.imageUrl ? (
          <Image source={thumb(it.imageUrl, 500)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={it.id} alt="" />
        ) : (
          <View style={styles.noPhoto}>
            <Icon name={Icons.photo} size={26} color={Colors.text3} />
          </View>
        )}
        {it.kind === 'friend' ? (
          <Pressable onPress={() => openProfile(it.owner)} hitSlop={6} style={styles.badge}>
            <Avatar uri={it.owner.image} name={it.owner.name} size={20} />
            <Txt variant="micro" style={{ fontFamily: Fonts.medium, color: '#FFFFFF' }} numberOfLines={1}>
              {firstName(it.owner.name) || 'Ami'}
            </Txt>
          </Pressable>
        ) : (
          it.popularity > 1 && (
            <View style={[styles.badge, { paddingLeft: 8 }]}>
              <Txt variant="micro" style={{ color: '#FFFFFF' }}>
                🔥 {it.popularity} listes
              </Txt>
            </View>
          )
        )}
      </View>
      <View style={styles.body}>
        <Txt variant="callout" numberOfLines={2}>
          {it.title}
        </Txt>
        <View style={styles.meta}>
          <Txt variant="micro" color="text3" numberOfLines={1} style={{ flex: 1 }}>
            {it.kind === 'friend' ? timeAgo(it.createdAt) : (domainOf(it.url) ?? '')}
          </Txt>
          {price && <Txt variant="price">{price}</Txt>}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  upcoming: { paddingHorizontal: Space.lg, gap: Space.sm, paddingTop: Space.xs },
  upcomingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: Space.md,
    borderRadius: Radius.pill,
    backgroundColor: Colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  chips: { paddingHorizontal: Space.lg, gap: Space.sm, alignItems: 'center' },
  chipSep: { width: StyleSheet.hairlineWidth, height: 20, backgroundColor: Colors.borderStrong, marginHorizontal: 2 },
  masonry: { flexDirection: 'row', gap: GAP, paddingHorizontal: Space.lg },
  tile: { borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: Colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  noPhoto: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    maxWidth: '85%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 3,
    paddingRight: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(10,10,10,0.72)',
  },
  body: { padding: Space.md, gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
