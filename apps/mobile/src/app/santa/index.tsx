import { router } from 'expo-router';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icons } from '@/components/icon';
import { NavBar } from '@/components/nav-bar';
import { Button, EmptyState, Skeleton, Txt } from '@/components/primitives';
import { SantaCard, SantaEyebrow } from '@/components/santa';
import { Colors, Radius, Space } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { errorMessage } from '@/lib/api';
import { leaveSanta } from '@/lib/santa';
import type { Santa } from '@/lib/types';

/** Secret Santa hub, reached from the top right of the home screen: mine, invitations, and "create one". */
export default function SantaHubScreen() {
  const insets = useSafeAreaInsets();
  const { data, loading, refreshing, refresh } = useApi<Santa[]>('/api/santas');
  const santas = data ?? [];
  const create = () => router.push('/santa/new');

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <NavBar title="Secret Santa" />
      <ScrollView
        contentContainerStyle={{ paddingTop: Space.md, paddingBottom: insets.bottom + Space.x3, gap: Space.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}>
        <View style={styles.intro}>
          <SantaEyebrow />
          <Txt variant="title2">Tirez au sort entre amis</Txt>
          <Txt variant="subhead" color="text2">
            Chacun découvre à qui il offre et voit sa liste d’envies. Personne ne sait qui lui offre.
          </Txt>
          <Button title="Créer un Secret Santa" icon={Icons.plus} onPress={create} style={{ marginTop: Space.sm }} />
        </View>

        {loading && !data ? (
          <View style={{ paddingHorizontal: Space.lg, gap: Space.md }}>
            {[0, 1].map((i) => (
              <Skeleton key={i} style={{ height: 150, borderRadius: Radius.xl }} />
            ))}
          </View>
        ) : santas.length === 0 ? (
          <EmptyState icon={Icons.gift} title="Aucun Secret Santa en cours" message="Ceux que vous créez ou auxquels on vous invite apparaîtront ici." />
        ) : (
          <>
            <Txt variant="headline" style={{ paddingHorizontal: Space.lg, paddingTop: Space.lg }}>
              En cours
            </Txt>
            {santas.map((s) => (
              <SantaCard
                key={s.id}
                santa={s}
                onAccept={() => router.push({ pathname: '/santa/[id]', params: { id: s.id } })}
                onDecline={() =>
                  void leaveSanta(s.id)
                    .then(refresh)
                    .catch((e) => Alert.alert('Erreur', errorMessage(e)))
                }
              />
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: {
    marginHorizontal: Space.lg,
    padding: Space.lg,
    gap: Space.sm,
    borderRadius: Radius.xl,
    backgroundColor: 'rgba(232,200,114,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(232,200,114,0.25)',
  },
});
