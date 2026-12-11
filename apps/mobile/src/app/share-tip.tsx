import { Platform, StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { ACCENT, ACCENT_SOFT, ShareSheetMock, Step } from '@/components/onboarding';
import { Button, Txt } from '@/components/primitives';
import { Sheet, useSheet } from '@/components/sheet';
import { Radius, Space } from '@/constants/theme';

/** Shown after adding a wish by pasting its link: the share sheet does it in 2 seconds. */
function ShareTipContent() {
  const { close } = useSheet();
  return (
    <View style={styles.container}>
      <View style={{ gap: Space.sm }}>
        <Txt variant="title2">La prochaine fois, 2 secondes suffisent</Txt>
        <Txt variant="body" color="text2">
          Plus besoin de copier le lien : partage le produit directement depuis la boutique, la photo et le prix se remplissent tout seuls.
        </Txt>
      </View>
      <ShareSheetMock />
      <View style={{ gap: Space.md }}>
        <Step n={1}>Sur la page du produit, touche « Partager ».</Step>
        <Step n={2}>Choisis Envly, puis la liste.</Step>
      </View>
      <View style={styles.tip}>
        <Icon name={Icons.sparkles} size={16} color={ACCENT} />
        <Txt variant="footnote" color="text2" style={{ flex: 1 }}>
          {Platform.OS === 'ios'
            ? 'Pour l’avoir toujours sous la main : dans « Partager », fais défiler les apps jusqu’à « Plus », touche « Modifier » et ajoute Envly à tes favoris.'
            : 'Envly n’apparaît pas ? Fais défiler la liste des apps. Il remontera tout seul dès que tu l’utilises.'}
        </Txt>
      </View>
      <Button title="Compris" onPress={() => close()} />
    </View>
  );
}

export default function ShareTipScreen() {
  return (
    <Sheet>
      <ShareTipContent />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Space.xl, paddingTop: Space.md, paddingBottom: Space.md, gap: Space.xl },
  tip: { flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: Radius.lg, backgroundColor: ACCENT_SOFT },
});
