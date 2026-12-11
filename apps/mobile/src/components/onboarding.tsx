import { useRef, useState } from 'react';
import { Platform, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Icons, type IconName } from '@/components/icon';
import { Button, Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

/** Black-and-white look: the accent is plain white (colour is kept for Secret Santa). */
export const ACCENT = Colors.text;
export const ACCENT_SOFT = 'rgba(255,255,255,0.08)';

/**
 * Welcome tour after sign-up: add a wish from any shop, share the list, secret reservations.
 * Rendered by the home screen in a full-screen modal (not a route: a navigation pushed while the
 * sign-in screens are being replaced could be dropped). `onDone` runs on finish or skip.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);

  const finish = () => {
    haptic.success();
    onDone();
  };
  const next = () => {
    if (page === PAGES.length - 1) return finish();
    haptic.select();
    scroll.current?.scrollTo({ x: (page + 1) * width, animated: true });
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + Space.md, paddingBottom: insets.bottom + Space.lg }]}>
      <View style={styles.top}>
        <Txt variant="footnote" color="text3">
          {page + 1} / {PAGES.length}
        </Txt>
        <Txt variant="callout" color="text2" onPress={finish} suppressHighlighting>
          Passer
        </Txt>
      </View>

      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {PAGES.map((P, i) => (
          <ScrollView key={i} style={{ width }} contentContainerStyle={styles.page}>
            <P />
          </ScrollView>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {PAGES.map((_, i) => (
            <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
        <Button title={page === PAGES.length - 1 ? 'C’est parti' : 'Suivant'} onPress={next} />
      </View>
    </View>
  );
}

function Title({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <View style={{ gap: Space.sm }}>
      <Txt variant="micro" style={styles.eyebrow}>
        {eyebrow}
      </Txt>
      <Txt style={styles.title}>{title}</Txt>
      <Txt variant="subhead" color="text2">
        {text}
      </Txt>
    </View>
  );
}

export function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepN}>
        <Txt variant="footnote" style={{ color: ACCENT, fontFamily: Fonts.semibold }}>
          {n}
        </Txt>
      </View>
      <Txt variant="body" style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

/** A share sheet row, Envly highlighted. */
export function ShareSheetMock() {
  const apps: { label: string; icon: IconName; on?: boolean }[] = [
    { label: 'Messages', icon: { ios: 'message.fill', android: 'sms' } },
    { label: 'Mail', icon: Icons.envelope },
    { label: 'Envly', icon: Icons.sparkles, on: true },
    { label: 'Notes', icon: { ios: 'note.text', android: 'sticky_note_2' } },
  ];
  return (
    <View style={styles.mock}>
      <Txt variant="micro" color="text3">
        {Platform.OS === 'ios' ? 'Partager' : 'Partager via'}
      </Txt>
      <View style={styles.apps}>
        {apps.map((a) => (
          <View key={a.label} style={{ alignItems: 'center', gap: 6, width: 64 }}>
            <View style={[styles.appIcon, a.on && styles.appIconOn]}>
              <Icon name={a.icon} size={24} color={a.on ? Colors.bg : Colors.text2} />
            </View>
            <Txt variant="micro" style={{ color: a.on ? ACCENT : Colors.text2, fontFamily: a.on ? Fonts.semibold : Fonts.regular }}>
              {a.label}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

function AddPage() {
  return (
    <View style={{ gap: Space.xxl }}>
      <Title
        eyebrow="1 · Tes envies"
        title="Ajoute une envie en 2 secondes"
        text="Depuis n’importe quelle boutique : Amazon, Zara, Fnac, IKEA, Etsy…"
      />
      <ShareSheetMock />
      <View style={{ gap: Space.md }}>
        <Step n={1}>
          Sur la page du produit ({Platform.OS === 'ios' ? 'Safari ou l’app de la boutique' : 'Chrome ou l’app de la boutique'}), touche « Partager ».
        </Step>
        <Step n={2}>Choisis Envly.</Step>
        <Step n={3}>La photo, le titre et le prix se remplissent tout seuls. Choisis la liste et c’est ajouté.</Step>
      </View>
      <View style={styles.tip}>
        <Icon name={Icons.sparkles} size={16} color={ACCENT} />
        <Txt variant="footnote" color="text2" style={{ flex: 1 }}>
          {Platform.OS === 'ios'
            ? 'Envly n’apparaît pas ? Fais défiler les apps jusqu’à « Plus », puis active Envly. Tu peux aussi copier le lien : Envly le propose en ouvrant « Ajouter ».'
            : 'Envly n’apparaît pas ? Fais défiler la liste des apps. Tu peux aussi copier le lien : Envly le propose en ouvrant « Ajouter ».'}
        </Txt>
      </View>
    </View>
  );
}

function SharePage() {
  return (
    <View style={{ gap: Space.xxl }}>
      <Title
        eyebrow="2 · Ta liste"
        title="Partage-la à tes proches"
        text="Rends ta liste publique et envoie le lien, par message ou en story. Ils la voient même sans l’app."
      />
      <View style={styles.mock}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <View style={[styles.appIcon, { backgroundColor: ACCENT_SOFT }]}>
            <Txt style={{ fontSize: 26, lineHeight: 34 }}>🎄</Txt>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="bodyMedium">Ma liste de Noël</Txt>
            <Txt variant="footnote" color="text3">
              envly.fr/w/ma-liste-de-noel
            </Txt>
          </View>
          <Icon name={Icons.share} size={18} color={ACCENT} />
        </View>
      </View>
      <View style={{ gap: Space.md }}>
        <Step n={1}>Ouvre une liste, touche « … » puis « Partager ».</Step>
        <Step n={2}>Ou partage ton profil depuis l’accueil : toutes tes listes publiques d’un coup.</Step>
      </View>
    </View>
  );
}

function ReservePage() {
  return (
    <View style={{ gap: Space.xxl }}>
      <Title
        eyebrow="3 · La surprise"
        title="Les réservations restent secrètes"
        text="Tes proches réservent un cadeau en un geste. Les autres voient qu’il est pris, pour ne pas l’offrir deux fois."
      />
      <View style={{ flexDirection: 'row', gap: Space.md }}>
        <View style={[styles.mock, { flex: 1, gap: Space.sm }]}>
          <Txt variant="micro" color="text3">
            Ce que voient tes proches
          </Txt>
          <View style={styles.thumb}>
            <Text style={styles.thumbEmoji}>🎧</Text>
          </View>
          <Txt variant="callout">Casque sans fil</Txt>
          <Txt variant="footnote" color="text2">
            ✓ Déjà réservé
          </Txt>
        </View>
        <View style={[styles.mock, { flex: 1, gap: Space.sm, borderColor: 'rgba(255,255,255,0.28)' }]}>
          <Txt variant="micro" color="text3">
            Ce que tu vois
          </Txt>
          <View style={styles.thumb}>
            <Text style={styles.thumbEmoji}>🎧</Text>
          </View>
          <Txt variant="callout">Casque sans fil</Txt>
          <Txt variant="footnote" style={{ color: ACCENT }}>
            Surprise préservée ✨
          </Txt>
        </View>
      </View>
      <View style={styles.tip}>
        <Icon name={Icons.lock} size={16} color={ACCENT} />
        <Txt variant="footnote" color="text2" style={{ flex: 1 }}>
          Tu ne vois jamais ce qui est réservé, ni par qui. Une fois le cadeau reçu, marque-le comme reçu et dis merci, sans savoir qui l’a offert.
        </Txt>
      </View>
    </View>
  );
}

const PAGES = [AddPage, SharePage, ReservePage];

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  // Explicit line height: the text style's default one is shorter than a 40 pt emoji and clips it.
  emoji: { fontSize: 40, lineHeight: 50, paddingTop: 2 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Space.xl, paddingBottom: Space.md },
  page: { paddingHorizontal: Space.xl, paddingTop: Space.lg, paddingBottom: Space.xl },
  eyebrow: { color: ACCENT, fontFamily: Fonts.semibold, letterSpacing: 1.5, textTransform: 'uppercase' },
  title: { fontFamily: Fonts.bold, fontSize: 30, lineHeight: 35, letterSpacing: -0.6, color: Colors.text },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  stepN: { width: 26, height: 26, borderRadius: 13, backgroundColor: ACCENT_SOFT, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  // Light tile like a product photo: Android's 🎧 has a black headband that vanishes on the dark card.
  thumb: { width: 56, height: 56, borderRadius: Radius.md, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center' },
  thumbEmoji: { fontSize: 32, lineHeight: 40, textAlign: 'center' },
  mock: { padding: Space.lg, gap: Space.md, borderRadius: Radius.xl, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border },
  apps: { flexDirection: 'row', justifyContent: 'space-between' },
  appIcon: { width: 56, height: 56, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.muted },
  appIconOn: { backgroundColor: ACCENT },
  tip: { flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: Radius.lg, backgroundColor: ACCENT_SOFT },
  bottom: { paddingHorizontal: Space.xl, gap: Space.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.borderStrong },
  dotOn: { width: 20, backgroundColor: ACCENT },
});
