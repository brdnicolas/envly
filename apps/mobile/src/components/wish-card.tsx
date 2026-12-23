import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { PoolBadge, PoolProgress } from '@/components/gift-pool-summary';
import { Icon, Icons } from '@/components/icon';
import { Txt } from '@/components/primitives';
import { WishOptionsPills } from '@/components/wish-options';
import { Colors, Fonts, Radius, Space, Type } from '@/constants/theme';
import { formatPrice } from '@/lib/api';
import { domainOf } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { openOptions } from '@/lib/options';
import { thumb } from '@/lib/image';
import type { Wish } from '@/lib/types';

export type CardAction = { title: string; icon: string; onPress: () => void; destructive?: boolean };

/**
 * Pinterest-style card: the photo keeps its natural ratio.
 * Tap → `onPress` (the shop, on my own lists) or, without it, `href` (the wish detail: photo, details, note, link, reserve). Long-press → native menu of `actions`.
 */
export function WishCard({
  wish,
  href,
  onPress,
  actions,
  reserved,
  received,
  takenForOwner,
  reservation,
}: {
  wish: Wish;
  href: Href;
  onPress?: () => void;
  actions: CardAction[];
  /** Friends' lists: someone already offers this gift. */
  reserved?: boolean;
  /** The owner marked it as received. */
  received?: boolean;
  /** My own list with `showReserved`: someone offers it (never who). */
  takenForOwner?: boolean;
  /** Friends' lists: a visible "Réserver" button (free) or "Réservé par vous" (mine). */
  /** Friends: reservation status, shown as a badge (reserving / cancelling happens in the wish detail). */
  reservation?: { state: 'free' | 'mine' | 'taken' };
}) {
  // Known size → the card has its final height immediately; otherwise measure on load (older wishes).
  const clamp = (r: number) => Math.min(Math.max(r, 0.6), 1.6);
  const stored = wish.imageWidth && wish.imageHeight ? clamp(wish.imageWidth / wish.imageHeight) : null;
  const [measured, setMeasured] = useState<number | null>(null);
  const ratio = stored ?? measured ?? 1;
  const price = formatPrice(wish.price);
  const domain = domainOf(wish.url);
  // The API only sends this to viewers, never to the list's owner or collaborators.
  const reservedBy = wish.reservation?.reservedBy.trim();
  const mine = reservation?.state === 'mine';
  const taken = reserved && !mine;
  // Friends: a running group gift shows its progress instead of "Réservé par…".
  const pool = reservation && !received ? wish.pool : null;
  const badge = pool
    ? null
    : !mine && !taken
      ? null
      : received
        ? 'Déjà offert'
        : mine
          ? 'Réservé par vous'
          : reservedBy
            ? `Réservé par ${reservedBy}`
            : 'Déjà réservé';
  // Dim the photo and the text, not the badge: the name must stay readable.
  const dim = reserved && styles.dim;

  // Link.Menu (the long-press menu) is iOS-only: Android opens the house options sheet instead.
  const onLongPress =
    Platform.OS === 'android' && actions.length > 0
      ? () => {
          haptic.select();
          openOptions(
            wish.title,
            actions.map((a) => ({ label: a.title, destructive: a.destructive, onPress: a.onPress }))
          );
        }
      : undefined;

  const card = (
    <Pressable style={styles.card} onLongPress={onLongPress}>
      {wish.imageUrl ? (
        <View style={{ aspectRatio: ratio, backgroundColor: reserved ? Colors.card : '#FFFFFF' }}>
          <Image
            alt=""
            source={thumb(wish.imageUrl, 600)}
            style={[StyleSheet.absoluteFill, dim]}
            contentFit="cover"
            transition={150}
            recyclingKey={wish.id}
            onLoad={(e) => {
              const { width, height } = e.source;
              if (!stored && width && height) setMeasured(clamp(width / height));
            }}
          />
          <WishOptionsPills options={wish.options} />
          {pool && pool.target != null && (
            <View style={styles.poolBar} pointerEvents="none">
              <PoolProgress pool={pool} track="rgba(0,0,0,0.25)" />
            </View>
          )}
        </View>
      ) : (
        <View style={[styles.placeholder, dim]}>
          <Icon name={Icons.photo} size={22} color={Colors.text3} />
          <WishOptionsPills options={wish.options} />
        </View>
      )}
      {((wish.isPriority && wish.imageUrl) || badge || pool) && (
        <View style={styles.corner} pointerEvents="none">
          {wish.isPriority && wish.imageUrl && (
            <View style={styles.star}>
              <Icon name={Icons.starFill} size={12} color="#FFFFFF" />
            </View>
          )}
          {pool && <PoolBadge pool={pool} />}
          {badge && (
            <View style={[styles.badge, mine && !received && styles.badgeMine]}>
              {mine && !received && <Icon name={Icons.check} size={10} color={Colors.success} weight="semibold" />}
              <Txt variant="micro" numberOfLines={1} style={[styles.badgeLabel, mine && !received && { color: Colors.success }]}>
                {badge}
              </Txt>
            </View>
          )}
        </View>
      )}
      <View style={[styles.info, dim]}>
        <Txt variant="callout" numberOfLines={2} style={{ fontSize: 13, lineHeight: 17 }}>
          {wish.title}
        </Txt>
        {(domain || price) && (
          <View style={styles.meta}>
            <Txt variant="micro" color="text3" numberOfLines={1} style={{ flex: 1 }}>
              {domain ?? ''}
            </Txt>
            {price && <Txt style={[Type.price, { color: Colors.text }]}>{price}</Txt>}
          </View>
        )}

        {takenForOwner && !received && (
          <View style={styles.status}>
            <Icon name={Icons.gift} size={11} color={Colors.success} weight="semibold" />
            <Txt variant="micro" style={{ color: Colors.success, fontFamily: Fonts.medium }}>
              Réservé par un proche
            </Txt>
          </View>
        )}

        {received && !taken && !mine && (
          <View style={styles.status}>
            <Icon name={Icons.gift} size={11} color={Colors.text3} weight="semibold" />
            <Txt variant="micro" color="text3">
              {reservation ? 'Déjà offert' : 'Reçu'}
            </Txt>
          </View>
        )}
      </View>
    </Pressable>
  );

  return (
    <Link
      href={href}
      asChild
      onPress={(e) => {
        if (!onPress) return;
        e.preventDefault();
        onPress();
      }}>
      <Link.Trigger>{card}</Link.Trigger>
      {actions.length > 0 && (
        <Link.Menu>
          {actions.map((a) => (
            <Link.MenuAction key={a.title} title={a.title} icon={a.icon as never} destructive={a.destructive} onPress={a.onPress} />
          ))}
        </Link.Menu>
      )}
    </Link>
  );
}

/** Two-column masonry. */
export function Masonry<T extends { id: string }>({ items, render }: { items: T[]; render: (item: T) => React.ReactNode }) {
  const cols: T[][] = [[], []];
  items.forEach((it, i) => cols[i % 2].push(it));
  return (
    <View style={styles.masonry}>
      {cols.map((col, c) => (
        <View key={c} style={styles.column}>
          {col.map((it) => (
            <View key={it.id}>{render(it)}</View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  status: { marginTop: 2, flexDirection: 'row', alignItems: 'center', gap: 4 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  placeholder: { aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.muted },
  dim: { opacity: 0.55 },
  corner: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  poolBar: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  badgeMine: { backgroundColor: 'rgba(0,0,0,0.82)' },
  badgeLabel: { flexShrink: 1, color: '#FFFFFF', fontFamily: Fonts.medium },
  star: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: Colors.star,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { padding: Space.md, gap: 6 },
  masonry: { flexDirection: 'row', gap: Space.md, alignItems: 'flex-start' },
  column: { flex: 1, gap: Space.md },
});
