import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icons } from "@/components/icon";
import { NavBar } from "@/components/nav-bar";
import {
  Avatar,
  Button,
  EmptyState,
  Skeleton,
  Txt,
} from "@/components/primitives";
import { Colors, Fonts, Radius, Space } from "@/constants/theme";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { setFollowing } from "@/lib/social";
import type { AppNotification } from "@/lib/types";

/** Notifications, Instagram-style: who, what, and a tap to their profile or the list. */
export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { data, loading, refreshing, refresh, mutate } =
    useApi<AppNotification[]>("/api/notifications");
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

  const update = (fn: (n: AppNotification) => AppNotification) =>
    mutate(items.map(fn));

  async function followBack(n: AppNotification) {
    const id = n.actor?.id;
    if (!id) return;
    haptic.success();
    update((x) => (x.actor?.id === id ? { ...x, following: true } : x));
    try {
      await setFollowing(id, true);
    } catch (e) {
      update((x) => (x.actor?.id === id ? { ...x, following: false } : x));
      Alert.alert("Erreur", errorMessage(e));
    }
  }

  async function respond(n: AppNotification, accept: boolean) {
    const { collectionId, collaboratorId } = n.data;
    if (!collectionId || !collaboratorId) return;
    try {
      await api(
        `/api/collections/${collectionId}/collaborators/${collaboratorId}`,
        { method: "PATCH", body: { status: accept ? "ACCEPTED" : "DECLINED" } },
      );
      haptic.success();
      update((x) => (x.id === n.id ? { ...x, pending: false } : x));
      if (accept)
        router.push({
          pathname: "/collection/[id]",
          params: { id: collectionId, name: n.data.collectionName ?? "" },
        });
    } catch (e) {
      Alert.alert("Erreur", errorMessage(e));
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar title="Notifications" />
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + Space.x3 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={Colors.text2}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ padding: Space.lg, gap: Space.md }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton
                  key={i}
                  style={{ height: 52, borderRadius: Radius.md }}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={Icons.bell}
              title="Aucune notification"
              message="Vous verrez ici qui vous suit, les listes partagées avec vous et les remerciements."
            />
          )
        }
        renderItem={({ item }) => (
          <Row
            n={item}
            fresh={!!fresh?.has(item.id)}
            onFollowBack={followBack}
            onRespond={respond}
          />
        )}
      />
    </View>
  );
}

function Row({
  n,
  fresh,
  onFollowBack,
  onRespond,
}: {
  n: AppNotification;
  fresh: boolean;
  onFollowBack: (n: AppNotification) => void;
  onRespond: (n: AppNotification, accept: boolean) => void;
}) {
  const d = n.data;
  const actor = n.actor;
  const name =
    actor?.name ??
    d.followerName ??
    d.invitedByName ??
    d.fromName ??
    "Quelqu’un";

  let text: string;
  let open: (() => void) | null = actor
    ? () =>
        router.push({
          pathname: "/user/[id]",
          params: {
            id: actor.id,
            name: actor.name ?? "",
            image: actor.image ?? "",
          },
        })
    : null;
  if (n.type === "NEW_FOLLOWER") text = "a commencé à vous suivre.";
  else if (n.type === "COLLABORATION_INVITE") {
    text = d.added
      ? `partage « ${d.collectionName} » avec vous${d.role === "EDITOR" ? " : vous pouvez y ajouter des envies" : ""}.`
      : `vous invite à collaborer sur « ${d.collectionName} ».`;
    if (d.collectionId && (d.added || !n.pending)) {
      const cid = d.collectionId;
      open = () =>
        router.push({
          pathname: "/collection/[id]",
          params: { id: cid, name: d.collectionName ?? "" },
        });
    }
  } else if (n.type === "THANKS")
    text = `vous remercie pour « ${d.wishTitle} » 💛${d.message ? `\n« ${d.message} »` : ""}`;
  else return null;

  return (
    <View style={[styles.row, fresh && { backgroundColor: Colors.card }]}>
      <Pressable
        onPress={open ? () => (haptic.select(), open()) : undefined}
        disabled={!open}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.6 }]}
        accessibilityRole={open ? "button" : undefined}
      >
        <Avatar uri={actor?.image} name={name} size={44} />
        <Txt variant="subhead" style={{ flex: 1 }}>
          <Txt variant="subhead" style={{ fontFamily: Fonts.semibold }}>
            {name}
          </Txt>{" "}
          {text}{" "}
          <Txt variant="footnote" color="text3">
            {timeAgo(n.createdAt)}
          </Txt>
        </Txt>
      </Pressable>
      {n.type === "NEW_FOLLOWER" && actor && !n.following && (
        <Button
          title="Suivre en retour"
          size="sm"
          onPress={() => onFollowBack(n)}
        />
      )}
      {n.pending && (
        <View style={{ flexDirection: "row", gap: Space.xs }}>
          <Button
            title="Refuser"
            size="sm"
            variant="outline"
            onPress={() => onRespond(n, false)}
          />
          <Button
            title="Accepter"
            size="sm"
            onPress={() => onRespond(n, true)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
  },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: Space.md },
});
