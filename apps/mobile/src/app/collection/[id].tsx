import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons } from '@/components/icon';
import { BOTTOM_ACTION_SPACE, BottomAction, useScrollReveal } from '@/components/bottom-action';
import { CollectionMenu, collectionActions, editCollection } from '@/components/collection-menu';
import { NavBar } from '@/components/nav-bar';
import { blockUser, reportUser } from '@/lib/social';
import { countdown, firstName } from '@/lib/format';
import { Avatar, Badge, Button, EmptyState, Skeleton, Txt } from '@/components/primitives';
import { useToast } from '@/components/toast';
import { Masonry, WishCard, type CardAction } from '@/components/wish-card';
import { Colors, Radius, Space } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import {
  confirm,
  deleteCollection,
  deleteWish,
  openProduct,
  setCollectionPublic,
  setShareLink,
  shareCollection,
  shareLink,
  updateWish,
  shareCollectionStory,
} from '@/lib/actions';
import { openOptions } from '@/lib/options';
import { collectionPath, errorMessage, privateCollectionUrl, publicCollectionUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { cancelReservation, reserveWish, useMyReservations } from '@/lib/reservations';
import type { CollectionDetail, Wish } from '@/lib/types';

export default function CollectionScreen() {
  const insets = useSafeAreaInsets();
  const reveal = useScrollReveal();
  const [scrolled, setScrolled] = useState(false);
  const toast = useToast();
  // `k`: opened from a private list's share link.
  const { id, name, k } = useLocalSearchParams<{ id: string; name?: string; k?: string }>();
  const { data, error, loading, refreshing, refresh, mutate } = useApi<CollectionDetail>(collectionPath(id, k));
  // Opened from a /w/<slug> link: switch to the real id so every action below targets it.
  useEffect(() => {
    if (data && data.id !== id) router.setParams({ id: data.id, name: data.name });
  }, [data, id]);

  const { user } = useAuth();
  const myReservations = useMyReservations();
  const isOwner = data?.role === 'owner';
  const isViewer = data?.role === 'viewer';
  const wishes = data?.wishes ?? [];
  const addHref = () => router.push({ pathname: '/add', params: { collectionId: id } });

  async function togglePublic() {
    if (!data) return;
    try {
      await setCollectionPublic(data.id, !data.isPublic);
      mutate({ ...data, isPublic: !data.isPublic });
      toast(data.isPublic ? 'Collection privée' : 'Collection publique');
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function copyLink() {
    if (!data) return;
    if (!data.isPublic) return void share();
    await Clipboard.setStringAsync(publicCollectionUrl(data.slug));
    haptic.success();
    toast('Lien copié');
  }

  async function share() {
    if (!data) return;
    const changed = await shareCollection(data, isOwner);
    if (changed) mutate({ ...data, ...changed });
  }

  /** Owner, private list shared by link: copy it, replace it (old link dies) or turn it off. */
  function privateLink() {
    if (!data?.shareKey) return;
    const url = privateCollectionUrl(data.slug, data.shareKey);
    const run = (action: 'reset' | 'off') => async () => {
      try {
        const shareKey = await setShareLink(data.id, action);
        mutate({ ...data, shareKey });
        toast(action === 'off' ? 'Lien désactivé' : 'Nouveau lien créé');
      } catch (e) {
        Alert.alert('Erreur', errorMessage(e));
      }
    };
    openOptions(
      'Lien privé',
      [
        { label: 'Partager le lien', onPress: () => void shareLink(url) },
        {
          label: 'Copier le lien',
          onPress: () =>
            void Clipboard.setStringAsync(url).then(() => {
              haptic.success();
              toast('Lien copié');
            }),
        },
        { label: 'Créer un nouveau lien', onPress: () => void run('reset')() },
        { label: 'Désactiver le lien', destructive: true, onPress: () => void run('off')() },
      ],
      {
        message:
          'Toute personne qui a ce lien peut voir la liste et réserver, même sans compte. Un nouveau lien ou la désactivation coupe l’accès à l’ancien.',
      }
    );
  }

  async function removeList() {
    if (!data) return;
    const ok = await confirm(`Supprimer « ${data.name} » ?`, 'La collection et tous ses souhaits seront supprimés.', 'Supprimer');
    if (!ok) return;
    try {
      await deleteCollection(data.id);
      toast('Collection supprimée');
      router.back();
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function togglePriority(w: Wish) {
    if (!data) return;
    mutate({ ...data, wishes: data.wishes.map((x) => (x.id === w.id ? { ...x, isPriority: !w.isPriority } : x)) });
    try {
      await updateWish(w.id, { isPriority: !w.isPriority });
    } catch (e) {
      mutate(data);
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function toggleReceived(w: Wish) {
    if (!data) return;
    const receivedAt = w.receivedAt ? null : new Date().toISOString();
    mutate({ ...data, wishes: data.wishes.map((x) => (x.id === w.id ? { ...x, receivedAt } : x)) });
    try {
      await updateWish(w.id, { received: !!receivedAt });
      if (receivedAt) {
        haptic.success();
        toast('Reçu 🎁 Vous pouvez dire merci');
      }
    } catch (e) {
      mutate(data);
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function removeWish(w: Wish) {
    if (!data) return;
    const ok = await confirm('Supprimer ce souhait ?', w.title, 'Supprimer');
    if (!ok) return;
    mutate({ ...data, wishes: data.wishes.filter((x) => x.id !== w.id) });
    try {
      await deleteWish(w.id);
      toast('Souhait supprimé');
    } catch (e) {
      mutate(data);
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function reserve(w: Wish) {
    if (!data) return;
    const owner = data.user.name ?? 'Le propriétaire';
    const ok = await confirm('Réserver ce cadeau ?', `Les autres verront que c'est vous qui l'offrez. ${owner} ne le saura pas.`, 'Réserver', false);
    if (!ok) return;
    try {
      await reserveWish(w.id, user?.name ?? 'Un ami');
      mutate({ ...data, wishes: data.wishes.map((x) => (x.id === w.id ? { ...x, reservation: { reservedBy: user?.name ?? '' } } : x)) });
      toast('Cadeau réservé');
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  async function unreserve(w: Wish) {
    if (!data) return;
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
      mutate({ ...data, wishes: data.wishes.map((x) => (x.id === w.id ? { ...x, reservation: null } : x)) });
      toast('Réservation annulée');
    } catch (e) {
      Alert.alert('Erreur', errorMessage(e));
    }
  }

  const detail = (w: Wish) => router.push({ pathname: '/wish/[id]', params: { id: w.id, collectionId: id, ...(k && { k }) } });
  const edit = (w: Wish) => router.push({ pathname: '/wish-edit', params: { id: w.id, collectionId: id } });

  function cardActions(w: Wish): CardAction[] {
    if (isViewer) {
      const mine = !!myReservations[w.id];
      return [
        ...(w.url ? [{ title: 'Voir le produit', icon: 'arrow.up.right', onPress: () => openProduct(w.url!) }] : []),
        { title: 'Détails', icon: 'info.circle', onPress: () => detail(w) },
        ...(mine
          ? [{ title: 'Annuler ma réservation', icon: 'xmark.circle', onPress: () => void unreserve(w) }]
          : !w.reservation && !w.receivedAt
            ? [{ title: 'Réserver ce cadeau', icon: 'gift', onPress: () => void reserve(w) }]
            : []),
      ];
    }
    return [
      { title: 'Modifier', icon: 'pencil', onPress: () => edit(w) },
      ...(isOwner
        ? [
            {
              title: w.receivedAt ? 'Pas encore reçu' : 'Marquer comme reçu',
              icon: w.receivedAt ? 'arrow.uturn.backward' : 'shippingbox',
              onPress: () => void toggleReceived(w),
            },
            ...(w.receivedAt
              ? [
                  {
                    title: 'Dire merci',
                    icon: 'heart',
                    onPress: () => router.push({ pathname: '/thanks', params: { wishId: w.id, title: w.title } }),
                  },
                ]
              : []),
          ]
        : []),
      {
        title: w.isPriority ? 'Retirer des favoris' : 'Ajouter aux favoris',
        icon: w.isPriority ? 'star.slash' : 'star',
        onPress: () => void togglePriority(w),
      },
      { title: 'Supprimer', icon: 'trash', destructive: true, onPress: () => void removeWish(w) },
    ];
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar
        title={data?.name ?? name}
        titleVisible={scrolled}
        right={
          data ? (
            <CollectionMenu
              groups={[
                ...collectionActions(data, isOwner, {
                  edit: () => editCollection(data),
                  share: () => void share(),
                  story: () => void shareCollectionStory(data),
                  copyLink: () => void copyLink(),
                  privateLink,
                  togglePublic: () => void togglePublic(),
                  remove: () => void removeList(),
                }),
                // Someone else's list (App Store guideline 1.2: report + block).
                isViewer
                  ? [
                      {
                        label: 'Signaler cette liste',
                        icon: 'flag',
                        onPress: () => reportUser({ userId: data.user.id, name: data.user.name, collectionId: data.id }, () => router.back()),
                      },
                      {
                        label: `Bloquer ${firstName(data.user.name) || 'cette personne'}`,
                        icon: 'hand.raised',
                        destructive: true,
                        onPress: () => void blockUser({ userId: data.user.id, name: data.user.name }).then((ok) => ok && router.back()),
                      },
                    ]
                  : [],
              ]}
            />
          ) : undefined
        }
      />
      <ScrollView
        style={{ backgroundColor: Colors.bg }}
        contentContainerStyle={{
          paddingHorizontal: Space.lg,
          paddingBottom: insets.bottom + (isViewer ? Space.x3 : BOTTOM_ACTION_SPACE + Space.xl),
          gap: Space.lg,
        }}
        onScroll={(e) => {
          reveal.onScroll(e);
          // The large title has scrolled under the bar: show the small one there.
          const past = e.nativeEvent.contentOffset.y > 44;
          if (past !== scrolled) setScrolled(past);
        }}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}>
        {data ? (
          <View style={styles.header}>
            <Txt variant="largeTitle" numberOfLines={3}>
              {data.name}
            </Txt>
            {!!data.description && (
              <Txt variant="subhead" color="text2">
                {data.description}
              </Txt>
            )}
            <View style={styles.ownerRow}>
              {isViewer ? (
                <Pressable
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Profil de ${data.user.name ?? 'cet ami'}`}
                  onPress={() =>
                    router.push({ pathname: '/user/[id]', params: { id: data.user.id, name: data.user.name ?? '', image: data.user.image ?? '' } })
                  }
                  style={({ pressed }) => [styles.ownerRow, { flex: 1 }, pressed && { opacity: 0.7 }]}>
                  <Avatar uri={data.user.image} name={data.user.name} size={40} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="bodyMedium" numberOfLines={1}>
                      {data.user.name ?? 'Un ami'}
                    </Txt>
                    <Txt variant="footnote" color="text2" numberOfLines={1}>
                      {[`${wishes.length} souhait${wishes.length > 1 ? 's' : ''}`, countdown(data.eventDate)].filter(Boolean).join(' · ')}
                    </Txt>
                  </View>
                </Pressable>
              ) : (
                <>
                  <Members
                    people={[data.user, ...(data.collaborators ?? []).map((c) => c.user)]}
                    onAdd={isOwner ? () => router.push({ pathname: '/collection-members', params: { collectionId: data.id } }) : undefined}
                  />
                  <View style={{ flex: 1 }}>
                    <Txt variant="bodyMedium" numberOfLines={1}>
                      {wishes.length} souhait{wishes.length > 1 ? 's' : ''}
                    </Txt>
                    {!!countdown(data.eventDate) && (
                      <Txt variant="footnote" color="text2" numberOfLines={1}>
                        {countdown(data.eventDate)}
                      </Txt>
                    )}
                  </View>
                  {isOwner ? (
                    <Pressable
                      onPress={togglePublic}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={data.isPublic ? 'Rendre privée' : 'Rendre publique'}>
                      {data.isPublic ? <Badge label="Publique" tone="success" icon={Icons.globe} /> : <Badge label="Privée" icon={Icons.lock} />}
                    </Pressable>
                  ) : data.isPublic ? (
                    <Badge label="Publique" tone="success" icon={Icons.globe} />
                  ) : (
                    <Badge label="Privée" icon={Icons.lock} />
                  )}
                </>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.header}>
            <Skeleton style={{ height: 34, width: '60%' }} />
            <Skeleton style={{ height: 40, width: '45%' }} />
          </View>
        )}

        {wishes.length > 0 ? (
          <Masonry
            items={wishes}
            render={(w) => (
              <WishCard
                wish={w}
                href={{ pathname: '/wish/[id]', params: { id: w.id, collectionId: id, ...(k && { k }) } }}
                // My own lists: straight to the shop (details stay in the long-press menu). Friends: the detail.
                onPress={!isViewer && w.url ? () => openProduct(w.url!) : undefined}
                actions={cardActions(w)}
                // A running group gift isn't dimmed: friends are invited to join it.
                reserved={isViewer && (!!w.reservation || !!w.receivedAt) && !myReservations[w.id] && !(w.pool && !w.receivedAt)}
                received={!!w.receivedAt}
                takenForOwner={!isViewer && !!w.reserved}
                reservation={isViewer ? { state: myReservations[w.id] ? 'mine' : w.reservation || w.receivedAt ? 'taken' : 'free' } : undefined}
              />
            )}
          />
        ) : loading ? (
          <View style={styles.skeletons}>
            <View style={{ flex: 1, gap: Space.md }}>
              <Skeleton style={{ height: 220, borderRadius: Radius.lg }} />
              <Skeleton style={{ height: 160, borderRadius: Radius.lg }} />
            </View>
            <View style={{ flex: 1, gap: Space.md }}>
              <Skeleton style={{ height: 170, borderRadius: Radius.lg }} />
              <Skeleton style={{ height: 230, borderRadius: Radius.lg }} />
            </View>
          </View>
        ) : error ? (
          <EmptyState
            icon={Icons.gift}
            title="Impossible de charger"
            message={error}
            action={<Button title="Réessayer" variant="outline" size="md" onPress={refresh} />}
          />
        ) : isViewer ? (
          <EmptyState icon={Icons.gift} title="Liste vide" message="Rien ici pour l'instant." />
        ) : (
          <Pressable onPress={addHref} style={styles.addTile}>
            <View style={styles.addIcon}>
              <Icon name={Icons.plus} size={20} />
            </View>
            <Txt variant="callout">Ajouter un souhait</Txt>
          </Pressable>
        )}
      </ScrollView>
      {data && !isViewer && <BottomAction title="Ajouter" visible={reveal.visible} onPress={addHref} />}
    </View>
  );
}

/**
 * Owner's photo (Instagram-style "+" badge when I can share) followed by the people with access.
 * Tapping opens who has access / what they can do.
 */
function Members({ people, onAdd }: { people: { id: string; name: string | null; image: string | null }[]; onAdd?: () => void }) {
  const [owner, ...others] = people;
  const shown = others.slice(0, 3);
  return (
    <Pressable
      onPress={onAdd}
      disabled={!onAdd}
      hitSlop={6}
      accessibilityRole={onAdd ? 'button' : undefined}
      accessibilityLabel={onAdd ? 'Partager la liste' : `${people.length} personne${people.length > 1 ? 's' : ''} ont accès`}
      style={({ pressed }) => [styles.members, pressed && { opacity: 0.7 }]}>
      <View>
        <Avatar uri={owner?.image} name={owner?.name} size={30} />
        {onAdd && (
          <View style={styles.plusBadge}>
            <Icon name={Icons.plus} size={10} color={Colors.bg} weight="bold" />
          </View>
        )}
      </View>
      {shown.map((p, i) => (
        <View key={p.id} style={[styles.memberRing, { marginLeft: i === 0 ? 4 : -10, zIndex: shown.length - i }]}>
          <Avatar uri={p.image} name={p.name} size={30} />
        </View>
      ))}
      {others.length > shown.length && (
        <View style={[styles.memberRing, styles.more, { marginLeft: -10 }]}>
          <Txt variant="micro" color="text2">
            +{others.length - shown.length}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  members: { flexDirection: 'row', alignItems: 'center' },
  memberRing: { borderRadius: 17, borderWidth: 2, borderColor: Colors.bg },
  more: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.card },
  // Instagram-style "+" on the owner's photo.
  plusBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.text,
    borderWidth: 2,
    borderColor: Colors.bg,
  },
  // Large title, then who it's for: the screen's entry point, with room before the grid.
  header: { gap: Space.md, paddingTop: Space.xs, paddingBottom: Space.sm },
  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  skeletons: { flexDirection: 'row', gap: Space.md },
  addTile: {
    height: 220,
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.md,
  },
  addIcon: { width: 48, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.text, alignItems: 'center', justifyContent: 'center' },
});
