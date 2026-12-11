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

const ACCENT = Colors.text; // black-and-white look (colour is kept for Secret Santa)

const GAP = 10;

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
  const stories = buildStories(friends);
  const tileWidth = (width - Space.lg * 2 - GAP) / 2;
  const all = data?.items ?? [];
  // Most-added ideas get their own rail on top (only in the full feed); the rest flows below.
  const trends = friendsOnly
    ? []
    : all
        .filter((i) => i.kind === 'idea' && i.popularity > 1)
        .sort((x, y) => popularity(y) - popularity(x))
        .slice(0, 8);
  const items = trends.length >= 3 ? all.filter((i) => !trends.includes(i)) : all;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar back={false} title="Découvrir" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE, gap: Space.xl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}>
        {stories.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories}>
            {stories.map((st) => (
              <Story key={st.user.id} story={st} />
            ))}
          </ScrollView>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="✨ Pour vous" selected={!friendsOnly} onPress={() => setFriendsOnly(false)} />
          <Chip label="👥 Amis" selected={friendsOnly} onPress={() => setFriendsOnly(true)} />
          <View style={styles.chipSep} />
          {(data?.budgets ?? []).map((b) => (
            <Chip key={b.key} label={b.label} selected={budget === b.key} onPress={() => setBudget(budget === b.key ? null : b.key)} />
          ))}
        </ScrollView>

        {trends.length >= 3 && (
          <View style={{ gap: Space.md }}>
            <SectionTitle title="🔥 Tendances" subtitle="Les plus ajoutés en ce moment" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
              {trends.map((it, i) => (
                <TrendCard key={it.id} item={it} rank={i + 1} />
              ))}
            </ScrollView>
          </View>
        )}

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
          <View style={{ gap: Space.md }}>
            <SectionTitle
              title={friendsOnly ? 'Chez vos amis' : 'Pour vous'}
              subtitle={friendsOnly ? 'Leurs derniers ajouts' : 'Les envies de vos amis et des idées à piquer'}
            />
            <Masonry items={items} tileWidth={tileWidth} />
          </View>
        )}
        <Txt variant="micro" color="text3" center style={{ paddingHorizontal: Space.xl }}>
          {AFFILIATE_DISCLOSURE}
        </Txt>
      </ScrollView>
    </View>
  );
}

const popularity = (it: FeedItem) => (it.kind === 'idea' ? it.popularity : 0);

type StoryItem = {
  user: { id: string; name: string | null; image: string | null };
  label: string;
  ring: boolean;
  emoji?: string;
  event?: UpcomingEvent;
};

/** Stories row: birthdays and dated lists coming up first, then friends who added something lately. */
function buildStories(friends: FriendsHome | undefined): StoryItem[] {
  if (!friends) return [];
  const seen = new Set<string>();
  const out: StoryItem[] = [];
  for (const e of friends.upcoming ?? []) {
    if (seen.has(e.user.id)) continue;
    seen.add(e.user.id);
    const when = e.days === 0 ? 'Aujourd’hui' : e.days === 1 ? 'Demain' : `J-${e.days}`;
    out.push({ user: e.user, label: when, ring: e.days <= 14, emoji: e.kind === 'birthday' ? '🎂' : '🎁', event: e });
  }
  const people = [...friends.people].sort((a, b) => Number(b.hasNew) - Number(a.hasNew) || (b.lastAddedAt ?? '').localeCompare(a.lastAddedAt ?? ''));
  for (const p of people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ user: p, label: firstName(p.name) || 'Ami', ring: p.hasNew });
  }
  return out.slice(0, 20);
}

function Story({ story: st }: { story: StoryItem }) {
  const e = st.event;
  const open = () =>
    e?.collection
      ? (haptic.select(), router.push({ pathname: '/collection/[id]', params: { id: e.collection.id, name: e.collection.name } }))
      : openProfile(st.user);
  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [styles.story, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={firstName(st.user.name) ?? 'Ami'}>
      <View style={[styles.storyRing, st.ring && { borderColor: ACCENT }]}>
        <Avatar uri={st.user.image} name={st.user.name} size={58} />
        {st.emoji && (
          <View style={styles.storyEmoji}>
            <Txt style={{ fontSize: 12 }}>{st.emoji}</Txt>
          </View>
        )}
      </View>
      <Txt
        variant="micro"
        numberOfLines={1}
        style={{ color: st.event && st.ring ? ACCENT : Colors.text2, fontFamily: st.event ? Fonts.semibold : Fonts.regular, maxWidth: 70 }}>
        {st.label}
      </Txt>
    </Pressable>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ paddingHorizontal: Space.lg, gap: 2 }}>
      <Txt variant="headline">{title}</Txt>
      {subtitle ? (
        <Txt variant="footnote" color="text3">
          {subtitle}
        </Txt>
      ) : null}
    </View>
  );
}

const addIdea = (it: FeedItem) => {
  haptic.select();
  router.push({
    pathname: '/discover-add',
    params: {
      title: it.title,
      ...(it.url && { url: it.url }),
      ...(it.imageUrl && { imageUrl: it.imageUrl }),
      ...(it.price != null && { price: String(it.price) }),
    },
  });
};

function TrendCard({ item: it, rank }: { item: FeedItem; rank: number }) {
  const price = formatPrice(it.price);
  return (
    <Pressable onPress={() => addIdea(it)} style={({ pressed }) => [styles.trend, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <View style={styles.trendImage}>
        {it.imageUrl ? (
          <Image source={thumb(it.imageUrl, 400)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={it.id} alt="" />
        ) : (
          <View style={styles.noPhoto}>
            <Icon name={Icons.photo} size={22} color={Colors.text3} />
          </View>
        )}
        <View style={styles.rank}>
          <Txt variant="caption" style={{ color: '#171717', fontFamily: Fonts.semibold }}>
            {rank}
          </Txt>
        </View>
        <AddButton onPress={() => addIdea(it)} />
      </View>
      <View style={{ gap: 2, paddingTop: Space.sm }}>
        <Txt variant="footnote" numberOfLines={2} style={{ color: Colors.text, fontFamily: Fonts.medium }}>
          {it.title}
        </Txt>
        <View style={styles.meta}>
          <Txt variant="micro" color="text3" style={{ flex: 1 }} numberOfLines={1}>
            🔥 {popularity(it)} listes
          </Txt>
          {price && <Txt variant="price">{price}</Txt>}
        </View>
      </View>
    </Pressable>
  );
}

/** Round "+" on idea photos: add it to one of my lists. */
function AddButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.add} accessibilityRole="button" accessibilityLabel="Ajouter à une liste">
      <Icon name={Icons.plus} size={14} color="#171717" />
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
      haptic.select();
      router.push({ pathname: '/collection/[id]', params: { id: it.collection.id, name: it.collection.name } });
    } else addIdea(it); // an idea: add it to one of my lists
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
          <>
            {it.popularity > 1 && (
              <View style={[styles.badge, { paddingLeft: 8 }]}>
                <Txt variant="micro" style={{ color: '#FFFFFF' }}>
                  🔥 {it.popularity} listes
                </Txt>
              </View>
            )}
            <AddButton onPress={open} />
          </>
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
  stories: { paddingHorizontal: Space.lg, gap: Space.md, paddingTop: Space.xs },
  story: { alignItems: 'center', gap: 6, width: 70 },
  storyRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: Colors.borderStrong },
  storyEmoji: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 2,
    borderColor: Colors.bg,
  },
  rail: { paddingHorizontal: Space.lg, gap: Space.md },
  trend: { width: 140 },
  trendImage: { width: 140, height: 140, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  rank: {
    position: 'absolute',
    left: 8,
    top: 8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT,
  },
  add: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  chips: { paddingHorizontal: Space.lg, gap: Space.sm, alignItems: 'center' },
  chipSep: { width: StyleSheet.hairlineWidth, height: 20, backgroundColor: Colors.borderStrong, marginHorizontal: 2 },
  masonry: { flexDirection: 'row', gap: GAP, paddingHorizontal: Space.lg },
  tile: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: Colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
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
