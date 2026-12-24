import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { PoolCard, poolAction } from '@/components/gift-pool-summary';
import { Icon, Icons } from '@/components/icon';
import { Button, Divider, IconButton, Skeleton, Txt } from '@/components/primitives';
import { Sheet, useSheet } from '@/components/sheet';
import { useToast } from '@/components/toast';
import { WishOptionsList } from '@/components/wish-options';
import { Colors, Fonts, Radius, Space, Type } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { confirm, deleteWish, openProduct, updateWish } from '@/lib/actions';
import { collectionPath, errorMessage, formatPrice } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { domainOf } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { openOptions } from '@/lib/options';
import { cancelReservation, reserveWish, useMyReservations } from '@/lib/reservations';
import type { CollectionDetail, Wish } from '@/lib/types';

/** Double-tap timing, read in an event handler (never during render). */
const timestamp = () => Date.now();

/** "Offrir ce cadeau" → "Seul" / "À plusieurs": the buttons slide into place. */
const SPLIT = LinearTransition.springify().damping(20).stiffness(220);

type ReservationState = 'free' | 'mine' | 'taken' | 'received';

/**
 * Wish detail as a bottom sheet: photo, price, details, note. Swipe down to close.
 * Friends get the two decision buttons (Voir le produit · Réserver) pinned at the bottom while the rest scrolls;
 * the owner gets favourite / edit / delete. Double-tap the photo to favourite (owner).
 */
function WishDetail() {
  const { close } = useSheet();
  const toast = useToast();
  const { user } = useAuth();
  const myReservations = useMyReservations();
  const { height, width: screenWidth } = useWindowDimensions();
  const { id, collectionId, k } = useLocalSearchParams<{ id: string; collectionId: string; k?: string }>();
  const { data, mutate } = useApi<CollectionDetail>(collectionPath(collectionId, k));
  const [burst, setBurst] = useState(0);
  // "Offrir ce cadeau" opened into "Seul" / "À plusieurs".
  const [choosing, setChoosing] = useState(false);
  const [ratio, setRatio] = useState(1);
  const lastTap = useRef(0);

  // A friend left for the shop from here: once back in the app, ask whether they bought it.
  const visiting = useRef<string | null>(null);
  const latest = useRef({ data, myReservations, user, mutate });
  useEffect(() => {
    latest.current = { data, myReservations, user, mutate };
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !visiting.current) return;
      const wishId = visiting.current;
      visiting.current = null;
      const { data: d, myReservations: mine, user: me, mutate: m } = latest.current;
      const w = d?.wishes.find((x) => x.id === wishId);
      if (!d || !w || w.reservation || w.receivedAt || mine[w.id]) return;
      openOptions(
        'Vous l’avez acheté ?',
        [
          {
            label: 'Réserver ce cadeau',
            onPress: () =>
              void reserveWish(w.id, me?.name ?? 'Un ami')
                .then(() => {
                  m({ ...d, wishes: d.wishes.map((x) => (x.id === w.id ? { ...x, reservation: { reservedBy: me?.name ?? '' } } : x)) });
                  toast('Cadeau réservé');
                })
                .catch((e) => Alert.alert('Erreur', errorMessage(e))),
          },
        ],
        { message: `Réservez « ${w.title} » pour que personne d’autre ne l’offre.`, cancelLabel: 'Pas encore' }
      );
    });
    return () => sub.remove();
  }, [toast]);

  const wish = data?.wishes.find((w) => w.id === id);
  if (!data || !wish) {
    return (
      <View style={{ paddingHorizontal: Space.lg, paddingTop: Space.sm, gap: Space.lg, height: 420 }}>
        <Skeleton style={{ height: 240, borderRadius: Radius.xl }} />
        <Skeleton style={{ height: 24, width: '80%' }} />
        <Skeleton style={{ height: 24, width: '30%' }} />
      </View>
    );
  }
  const collection: CollectionDetail = data;
  const w: Wish = wish;
  const isFriend = collection.role === 'viewer';
  const reservation: ReservationState | null = !isFriend
    ? null
    : myReservations[w.id]
      ? 'mine'
      : w.receivedAt
        ? 'received'
        : w.reservation
          ? 'taken'
          : 'free';
  const reservedBy = w.reservation?.reservedBy?.trim();
  // Friends: a running group gift replaces the "already reserved" note (progress + join).
  const pool = isFriend && !w.receivedAt ? w.pool : null;
  // My own list with `showReserved`: someone offers it, never who.
  const takenForOwner = !isFriend && !!w.reserved && !w.receivedAt;
  const domain = domainOf(w.url);
  const priceLabel = formatPrice(w.price);

  function patchLocal(patch: Partial<Wish>) {
    mutate({ ...collection, wishes: collection.wishes.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) });
  }

  async function togglePriority() {
    const next = !w.isPriority;
    haptic.select();
    patchLocal({ isPriority: next });
    try {
      await updateWish(w.id, { isPriority: next });
    } catch (e) {
      patchLocal({ isPriority: !next });
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  function onImagePress() {
    if (isFriend) return;
    const now = timestamp();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      if (!w.isPriority) setBurst((b) => b + 1);
      void togglePriority();
    } else {
      lastTap.current = now;
    }
  }

  // Group gift: its own sheet, opened once this one is gone.
  function openPool() {
    close(() => router.push(`/gift-pool/${w.id}`));
  }

  async function reserve(chosen = false) {
    const owner = collection.user.name ?? 'Le propriétaire';
    // Already chosen in "Offrir ce cadeau": no second confirmation.
    const ok =
      chosen ||
      (await confirm('Réserver ce cadeau ?', `Les autres verront que c'est vous qui l'offrez. ${owner} ne le saura pas.`, 'Réserver', false));
    if (!ok) return;
    try {
      await reserveWish(w.id, user?.name ?? 'Un ami');
      patchLocal({ reservation: { reservedBy: user?.name ?? '' } });
      toast('Cadeau réservé');
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function unreserve() {
    const ok = await confirm(
      'Annuler votre réservation ?',
      `« ${w.title} » redeviendra disponible pour les autres.`,
      'Annuler la réservation',
      true,
      'Garder'
    );
    if (!ok) return;
    try {
      await cancelReservation(w.id);
      patchLocal({ reservation: null });
      toast('Réservation annulée');
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function remove() {
    const ok = await confirm('Supprimer ce souhait ?', w.title, 'Supprimer');
    if (!ok) return;
    try {
      await deleteWish(w.id);
      mutate({ ...collection, wishes: collection.wishes.filter((x) => x.id !== w.id) });
      toast('Souhait supprimé');
      close();
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  function visitProduct() {
    if (reservation === 'free') visiting.current = w.id;
    openProduct(w.url!);
  }

  return (
    // Fills an expanded sheet with the buttons kept at the bottom.
    <View style={{ flexShrink: 1, flexGrow: 1, justifyContent: 'space-between' }}>
      <ScrollView
        alwaysBounceVertical={false}
        style={{ flexShrink: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={onImagePress}
          accessibilityRole="imagebutton"
          accessibilityLabel={isFriend ? 'Photo du produit' : 'Photo du produit. Toucher deux fois pour ajouter aux favoris.'}
          style={styles.imageCard}>
          {w.imageUrl ? (
            <Image
              alt=""
              source={w.imageUrl}
              // Full-bleed like on the cards: the frame takes the photo's own proportions (clamped), so it
              // fills edge to edge with next to no cropping.
              style={[styles.photo, { height: Math.min((screenWidth - Space.lg * 2) / ratio, height * 0.5) }]}
              contentFit="cover"
              transition={150}
              onLoad={(e) => {
                const { width, height: h } = e.source;
                if (width && h) setRatio(Math.min(Math.max(width / h, 0.8), 1.5));
              }}
            />
          ) : (
            <View style={styles.placeholder}>
              <Icon name={Icons.photo} size={28} color={Colors.text3} />
            </View>
          )}
          {w.isPriority && (
            <View style={styles.priorityTag}>
              <Icon name={Icons.starFill} size={11} color="#111111" />
              <Txt variant="micro" style={{ color: '#111111', fontFamily: Fonts.semibold }}>
                Coup de cœur
              </Txt>
            </View>
          )}
          {burst > 0 && (
            <Animated.View key={burst} entering={FadeIn.duration(120)} exiting={FadeOut.duration(400)} style={styles.burst} pointerEvents="none">
              <BurstStar onDone={() => setBurst(0)} />
            </Animated.View>
          )}
        </Pressable>

        <View style={{ gap: Space.sm }}>
          <View style={styles.metaRow}>
            <Txt variant="footnote" color="text3" numberOfLines={1} style={{ flex: 1 }}>
              {[domain, collection.name].filter(Boolean).join(' · ')}
            </Txt>
            <IconButton icon={Icons.share} label="Partager" onPress={() => void Share.share({ message: w.url ? `${w.title} ${w.url}` : w.title })} />
          </View>
          <Txt variant="title2">{w.title}</Txt>
          {priceLabel && <Txt style={[Type.priceLarge, { color: Colors.text }]}>{priceLabel}</Txt>}
        </View>

        {/* Above the note: the giver must not miss the size / colour. */}
        <WishOptionsList options={w.options} />

        {!!w.description && (
          <View style={{ gap: Space.xs }}>
            <Txt variant="footnote" color="text3" style={{ letterSpacing: 0.6 }}>
              {isFriend ? `LE MOT DE ${(collection.user.name?.split(' ')[0] ?? '').toUpperCase()}`.trim() : 'NOTE'}
            </Txt>
            <Txt variant="body" color="text2">
              {w.description}
            </Txt>
          </View>
        )}

        {!isFriend && (
          <View style={styles.list}>
            <Row
              icon={w.isPriority ? Icons.starFill : Icons.star}
              iconColor={w.isPriority ? Colors.star : Colors.text}
              label={w.isPriority ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              onPress={() => void togglePriority()}
            />
            <Divider style={{ marginLeft: 50 }} />
            <Row icon={Icons.pencil} label="Modifier" onPress={() => router.push({ pathname: '/wish-edit', params: { id: w.id, collectionId } })} />
            <Divider style={{ marginLeft: 50 }} />
            <Row icon={Icons.trash} iconColor={Colors.danger} label="Supprimer" danger onPress={() => void remove()} />
          </View>
        )}
      </ScrollView>

      {/* Pinned actions: always in reach, whatever the length of the details / note. */}
      {(reservation || w.url || takenForOwner) && (
        <View style={styles.footer}>
          {takenForOwner && (
            <View style={styles.reservedNote}>
              <Icon name={Icons.gift} size={16} color={Colors.success} />
              <Txt variant="callout" style={{ flex: 1 }}>
                Réservé par un proche : inutile de l’acheter.
              </Txt>
            </View>
          )}
          {pool && <PoolCard pool={pool} />}
          {reservation && reservation !== 'free' && !pool && (
            <View style={styles.reservedNote}>
              <Icon
                name={reservation === 'mine' ? Icons.check : Icons.gift}
                size={16}
                color={reservation === 'mine' ? Colors.success : Colors.text2}
              />
              <Txt variant="callout" color={reservation === 'mine' ? 'text' : 'text2'} style={{ flex: 1 }}>
                {reservation === 'mine'
                  ? 'Vous offrez ce cadeau'
                  : reservation === 'received'
                    ? 'Déjà offert'
                    : reservedBy
                      ? `Déjà réservé par ${reservedBy}`
                      : 'Déjà réservé'}
              </Txt>
              {reservation === 'mine' && (
                <Pressable onPress={() => void unreserve()} hitSlop={8} accessibilityRole="button">
                  <Txt variant="footnote" color="text2">
                    Annuler
                  </Txt>
                </Pressable>
              )}
            </View>
          )}
          {reservation === 'free' || pool ? (
            // One main action, the shop as a square icon next to it. "Offrir ce cadeau" splits into "Seul" / "À plusieurs".
            <View style={{ flexDirection: 'row', gap: Space.sm }}>
              <Animated.View layout={SPLIT} style={{ flex: 1 }}>
                {pool ? (
                  <Button title={poolAction(pool)} icon={Icons.people} onPress={openPool} />
                ) : (
                  <Button
                    title={choosing ? 'Seul' : 'Offrir ce cadeau'}
                    icon={Icons.gift}
                    onPress={() => {
                      if (choosing) return void reserve(true);
                      haptic.select();
                      setChoosing(true);
                    }}
                  />
                )}
              </Animated.View>
              {choosing && !pool && (
                <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} layout={SPLIT} style={{ flex: 1 }}>
                  <Button title="À plusieurs" icon={Icons.people} onPress={openPool} />
                </Animated.View>
              )}
              <Animated.View layout={SPLIT}>
                {choosing && !pool ? (
                  <Pressable onPress={() => setChoosing(false)} style={styles.shopButton} accessibilityRole="button" accessibilityLabel="Retour">
                    <Animated.View entering={FadeIn.duration(180)}>
                      <Icon name={Icons.close} size={18} color={Colors.text} />
                    </Animated.View>
                  </Pressable>
                ) : (
                  w.url && (
                    <Pressable
                      onPress={visitProduct}
                      style={styles.shopButton}
                      accessibilityRole="link"
                      accessibilityLabel={`Voir sur ${domain ?? 'le site'}`}>
                      <Icon name={Icons.arrowUpRight} size={20} color={Colors.text} />
                    </Pressable>
                  )
                )}
              </Animated.View>
            </View>
          ) : (
            w.url && <Button title="Voir le produit" iconRight={Icons.arrowUpRight} onPress={visitProduct} />
          )}
        </View>
      )}
    </View>
  );
}

export default function WishSheet() {
  return (
    <Sheet maxHeight="92%">
      <WishDetail />
    </Sheet>
  );
}

/** Star shown briefly after a double-tap. */
function BurstStar({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 700);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <View style={styles.burstInner}>
      <Icon name={Icons.starFill} size={56} color={Colors.star} />
    </View>
  );
}

function Row({
  icon,
  label,
  onPress,
  danger,
  iconColor,
}: {
  icon: typeof Icons.star;
  label: string;
  onPress: () => void;
  danger?: boolean;
  iconColor?: string;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.elevated }]} accessibilityRole="button">
      <Icon name={icon} size={18} color={iconColor ?? Colors.text} />
      <Txt variant="bodyMedium" style={{ flex: 1, color: danger ? Colors.danger : Colors.text }}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.lg, paddingTop: Space.xs, paddingBottom: Space.lg, gap: Space.lg },
  imageCard: { alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  placeholder: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: Radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
  },
  priorityTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: Colors.star,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginBottom: -Space.xs },
  burst: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  burstInner: { width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(10,10,10,0.55)', alignItems: 'center', justifyContent: 'center' },
  list: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.lg, paddingHorizontal: Space.lg, height: 52 },
  footer: {
    gap: Space.sm,
    paddingHorizontal: Space.lg,
    paddingTop: Space.md,
  },
  shopButton: {
    width: 50,
    height: 50,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
  },
  reservedNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.lg,
    paddingVertical: 12,
    borderRadius: Radius.lg,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});
