import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Avatar, Button, Chip, ErrorText, Field, KeyboardDoneBar, Txt } from '@/components/primitives';
import { Sheet, SheetFooter, SheetHeader, SheetScrollView } from '@/components/sheet';
import { useToast } from '@/components/toast';
import { Colors, Radius, Space } from '@/constants/theme';
import { invalidate, useApi } from '@/hooks/use-api';
import { confirm, openProduct } from '@/lib/actions';
import { api, API_URL, authHeaders, errorMessage, formatPrice } from '@/lib/api';
import { haptic } from '@/lib/haptics';

/**
 * Group gift ("cadeau commun") on a wish. Envly never handles the money: each participant pledges an amount and
 * pays the organizer directly (payment link or SEPA transfer). Same screen on the website: app/gift-pool/[id]/page.tsx.
 */

type Person = { id: string; name: string | null; image: string | null };
type Pool = {
  id: string;
  organizer: Person;
  isOrganizer: boolean;
  target: number | null;
  collected: number;
  paid: number;
  note: string | null;
  closedAt: string | null;
  me: { amount: number; paid: boolean } | null;
  participants: { user: Person; isOrganizer: boolean; amount?: number; paid?: boolean }[];
  payment: null | { payLink: string | null; iban: string | null; holder: string | null };
};
type PoolData = {
  wish: { id: string; title: string; price: number | null; url: string | null; imageUrl: string | null };
  recipientName: string | null;
  canStart: boolean;
  reason?: string;
  pool: Pool | null;
};

const eur = (n: number) => formatPrice(n) ?? `${n} €`;

function GiftPoolContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `/api/wishes/${id}/pool`;
  const { data: fetched, error } = useApi<PoolData>(path);
  const [local, setLocal] = useState<PoolData | null>(null);
  const data = local ?? fetched;

  const update = (d: PoolData) => {
    setLocal(d);
    invalidate(path);
  };

  return (
    <View style={{ flexShrink: 1 }}>
      <SheetHeader title="Cadeau commun" subtitle={data?.recipientName ? `Pour ${data.recipientName}` : undefined} />
      {!data ? (
        error ? (
          <Txt color="text2" center style={{ padding: Space.xxl }}>
            Ce cadeau commun n’est pas disponible. Sur votre propre liste, il reste caché pour garder la surprise.
          </Txt>
        ) : (
          <ActivityIndicator color={Colors.text2} style={{ padding: Space.x4 }} />
        )
      ) : data.pool ? (
        <PoolView data={data} pool={data.pool} onChange={update} />
      ) : data.canStart ? (
        <StartForm data={data} onChange={update} />
      ) : (
        <SheetScrollView contentContainerStyle={styles.body}>
          <WishRow data={data} />
          <Txt color="text2" center>
            {data.reason ?? 'Impossible de lancer un cadeau commun ici.'}
          </Txt>
        </SheetScrollView>
      )}
      <KeyboardDoneBar />
    </View>
  );
}

function WishRow({ data }: { data: PoolData }) {
  return (
    <View style={styles.wishRow}>
      <View style={styles.wishImage}>
        {data.wish.imageUrl ? (
          <Image source={{ uri: data.wish.imageUrl }} style={StyleSheet.absoluteFill} contentFit="contain" />
        ) : (
          <Icon name={Icons.gift} size={22} color="#999" />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline" numberOfLines={2}>
          {data.wish.title}
        </Txt>
        {data.wish.price != null && (
          <Txt variant="subhead" color="text2">
            {eur(data.wish.price)}
          </Txt>
        )}
      </View>
    </View>
  );
}

// ── Start ────────────────────────────────────────────────────────────────────────────────────────────────

function StartForm({ data, onChange }: { data: PoolData; onChange: (d: PoolData) => void }) {
  const toast = useToast();
  const [target, setTarget] = useState(data.wish.price ? String(data.wish.price) : '');
  const [amount, setAmount] = useState('');
  const [payLink, setPayLink] = useState('');
  const [iban, setIban] = useState('');
  const [holder, setHolder] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      onChange(
        await api<PoolData>(`/api/wishes/${data.wish.id}/pool`, {
          method: 'POST',
          body: { target, amount: amount || undefined, payLink, iban, holder, note },
        })
      );
      haptic.success();
      toast('Cadeau commun lancé ! Invitez vos proches.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <WishRow data={data} />
        <View style={styles.card}>
          <Txt variant="bodyMedium">Comment ça marche</Txt>
          <Txt variant="subhead" color="text2">
            1. Vous lancez la cagnotte et invitez vos proches.{'\n'}2. Chacun indique sa part et vous l’envoie directement.{'\n'}3. Vous achetez le
            cadeau. {data.recipientName ?? 'La personne'} ne voit rien.
          </Txt>
          <View style={styles.inline}>
            <Icon name={Icons.lock} size={13} color={Colors.text3} />
            <Txt variant="footnote" color="text3">
              Envly ne touche jamais l’argent.
            </Txt>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: Space.md }}>
          <Field
            label="Montant à réunir"
            value={target}
            onChangeText={setTarget}
            keyboardType="decimal-pad"
            placeholder="380"
            containerStyle={{ flex: 1 }}
          />
          <Field
            label="Votre part"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="Optionnel"
            containerStyle={{ flex: 1 }}
          />
        </View>

        <View style={{ gap: Space.md }}>
          <View style={{ gap: 2 }}>
            <Txt variant="bodyMedium">Comment vous envoyer l’argent ?</Txt>
            <Txt variant="footnote" color="text2">
              Un lien de paiement, un IBAN, ou les deux. Visible seulement par les participants.
            </Txt>
          </View>
          <Field
            label="Lien Lydia, Wero, PayPal.me, Revolut…"
            value={payLink}
            onChangeText={setPayLink}
            placeholder="paypal.me/votre-nom"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <Field label="IBAN" value={iban} onChangeText={setIban} placeholder="FR76 …" autoCapitalize="characters" autoCorrect={false} />
          {!!iban.trim() && (
            <Field label="Titulaire du compte" value={holder} onChangeText={setHolder} placeholder="Prénom Nom" autoCapitalize="words" />
          )}
        </View>

        <Field
          label="Un mot pour les participants"
          value={note}
          onChangeText={setNote}
          placeholder="On se cotise pour son anniversaire !"
          multiline
        />

        <Txt variant="footnote" color="text3" center>
          Le souhait apparaîtra comme réservé pour les autres. L’IBAN est chiffré et effacé à la clôture.
        </Txt>
      </SheetScrollView>
      <SheetFooter>
        <ErrorText message={error} />
        <Button title="Lancer le cadeau commun" icon={Icons.people} loading={saving} onPress={() => void submit()} />
      </SheetFooter>
    </>
  );
}

// ── Pool ─────────────────────────────────────────────────────────────────────────────────────────────────

function PoolView({ data, pool, onChange }: { data: PoolData; pool: Pool; onChange: (d: PoolData) => void }) {
  const toast = useToast();
  const base = `/api/wishes/${data.wish.id}/pool`;
  const [amount, setAmount] = useState(pool.me ? String(pool.me.amount) : '');
  const [busy, setBusy] = useState(false);
  const pct = pool.target ? Math.min(100, (pool.collected / pool.target) * 100) : 0;
  const closed = !!pool.closedAt;

  async function run(fn: () => Promise<PoolData>, ok?: string) {
    setBusy(true);
    try {
      onChange(await fn());
      haptic.select();
      if (ok) toast(ok);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const pledge = () =>
    void run(
      () => api<PoolData>(`${base}/pledge`, { method: 'PUT', body: { amount } }),
      pool.me ? 'Participation modifiée' : 'Merci ! Envoyez maintenant votre part.'
    );
  const edited = !!pool.me && amount !== String(pool.me.amount);
  const payLink = pool.payment?.payLink;
  const payHost = payLink ? payLink.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : null;

  const invite = () =>
    void Share.share({
      message: `On se cotise pour offrir « ${data.wish.title} »${data.recipientName ? ` à ${data.recipientName}` : ''} 🎁 Tu participes ? ${API_URL}/gift-pool/${data.wish.id}`,
    });

  /**
   * The footer holds only this person's next step, so it's never a row of equal buttons:
   * organizer → invite (and buy); not in yet → participate; in → pay, or save a changed amount.
   */
  const next = closed ? null : pool.isOrganizer ? (
    <View style={{ flexDirection: 'row', gap: Space.sm }}>
      <Button title="Inviter des proches" icon={Icons.share} onPress={invite} style={{ flex: 1 }} />
      {data.wish.url && <Button title="Acheter" variant="outline" iconRight={Icons.arrowUpRight} onPress={() => openProduct(data.wish.url!)} />}
    </View>
  ) : !pool.me || edited ? (
    <Button
      title={pool.me ? 'Modifier ma participation' : amount ? `Participer · ${eur(Number(amount.replace(',', '.')) || 0)}` : 'Participer'}
      disabled={busy || !amount}
      loading={busy}
      onPress={pledge}
    />
  ) : payLink && !pool.me.paid ? (
    <Button title={`Payer ${eur(pool.me.amount)} avec ${payHost}`} iconRight={Icons.arrowUpRight} onPress={() => void Linking.openURL(payLink)} />
  ) : null;

  return (
    <>
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <WishRow data={data} />
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Txt variant="title">{eur(pool.collected)}</Txt>
            {pool.target != null && (
              <Txt variant="subhead" color="text2">
                sur {eur(pool.target)}
              </Txt>
            )}
          </View>
          {pool.target != null && (
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%` }]} />
            </View>
          )}
          <Txt variant="subhead" color="text2">
            {pool.participants.length} participant{pool.participants.length > 1 ? 's' : ''} · organisé par{' '}
            {pool.isOrganizer ? 'vous' : pool.organizer.name}
            {pool.payment && pool.paid > 0 ? ` · ${eur(pool.paid)} reçus` : ''}
          </Txt>
          {pool.note && (
            <View style={styles.note}>
              <Txt variant="subhead">{pool.note}</Txt>
            </View>
          )}
          {closed && (
            <View style={styles.inline}>
              <Icon name={Icons.check} size={15} color={Colors.text} />
              <Txt variant="subhead">Cagnotte clôturée, le cadeau est acheté.</Txt>
            </View>
          )}
        </View>

        {!closed && (
          <View style={{ gap: Space.md }}>
            <Field
              label={pool.me ? 'Votre participation' : 'Combien mettez-vous ?'}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="30"
              right={<Txt color="text3">€</Txt>}
            />
            {!pool.me && (
              <View style={{ flexDirection: 'row', gap: Space.sm }}>
                {[10, 20, 30, 50].map((n) => (
                  <Chip key={n} label={`${n} €`} selected={amount === String(n)} onPress={() => setAmount(String(n))} />
                ))}
              </View>
            )}
            {pool.me && !pool.isOrganizer && (
              <Pressable onPress={() => void run(() => api<PoolData>(`${base}/pledge`, { method: 'DELETE' }), 'Vous ne participez plus')} hitSlop={8}>
                <Txt variant="footnote" color="text2">
                  Ne plus participer
                </Txt>
              </Pressable>
            )}
          </View>
        )}

        {pool.payment && !closed && (pool.payment.payLink || pool.payment.iban) && <PaySection data={data} pool={pool} />}

        <View style={{ gap: Space.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Txt variant="bodyMedium">Participants</Txt>
            {!closed && !pool.isOrganizer && (
              <Pressable onPress={invite} hitSlop={8} accessibilityRole="button">
                <Txt variant="subhead" color="text2">
                  Inviter
                </Txt>
              </Pressable>
            )}
          </View>
          {pool.participants.length === 0 ? (
            <Txt variant="subhead" color="text2">
              Personne pour l’instant. Invitez vos proches !
            </Txt>
          ) : (
            <View style={styles.list}>
              {pool.participants.map((p, i) => (
                <View key={p.user.id} style={[styles.person, i > 0 && styles.personBorder]}>
                  <Avatar uri={p.user.image} name={p.user.name} size={36} />
                  <Txt style={{ flex: 1 }} numberOfLines={1}>
                    {p.user.name ?? 'Un ami'}
                  </Txt>
                  {p.amount != null && <Txt variant="subhead">{eur(p.amount)}</Txt>}
                  {p.isOrganizer ? (
                    <Txt variant="caption" color="text3">
                      Organisateur
                    </Txt>
                  ) : pool.isOrganizer ? (
                    <Pressable
                      disabled={busy}
                      onPress={() => void run(() => api<PoolData>(base, { method: 'PATCH', body: { paid: { userId: p.user.id, paid: !p.paid } } }))}
                      style={[styles.paidPill, p.paid && styles.paidPillOn]}
                      hitSlop={6}>
                      <Txt variant="caption" color={p.paid ? Colors.onPrimary : 'text2'}>
                        {p.paid ? 'Reçu ✓' : 'Marquer reçu'}
                      </Txt>
                    </Pressable>
                  ) : (
                    p.paid != null && (
                      <Txt variant="caption" color={p.paid ? 'text' : 'text3'}>
                        {p.paid ? 'Payé ✓' : 'En attente'}
                      </Txt>
                    )
                  )}
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={{ gap: Space.sm }}>
          {pool.isOrganizer && !closed && (
            <View style={styles.organizerLinks}>
              <Pressable
                hitSlop={8}
                onPress={async () => {
                  if (await confirm('Clôturer la cagnotte ?', 'Les participations seront figées et votre IBAN effacé.', 'Clôturer', false))
                    void run(() => api<PoolData>(base, { method: 'PATCH', body: { close: true } }), 'Cagnotte clôturée');
                }}>
                <Txt variant="subhead" color="text2">
                  Clôturer
                </Txt>
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={async () => {
                  if (await confirm('Annuler le cadeau commun ?', 'Le souhait redeviendra disponible.', 'Annuler la cagnotte', true, 'Garder'))
                    void run(() => api<PoolData>(base, { method: 'DELETE' }), 'Cadeau commun annulé');
                }}>
                <Txt variant="subhead" color={Colors.danger}>
                  Annuler la cagnotte
                </Txt>
              </Pressable>
            </View>
          )}
        </View>

        <View style={[styles.inline, { justifyContent: 'center' }]}>
          <Icon name={Icons.lock} size={13} color={Colors.text3} />
          <Txt variant="footnote" color="text3">
            {data.recipientName ?? 'La personne'} ne voit pas cette cagnotte.
          </Txt>
        </View>
      </SheetScrollView>
      {next && <SheetFooter>{next}</SheetFooter>}
    </>
  );
}

function PaySection({ data, pool }: { data: PoolData; pool: Pool }) {
  const toast = useToast();
  const pay = pool.payment!;
  const amount = pool.me?.amount;
  const host = pay.payLink ? pay.payLink.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : null;
  const qr = `${API_URL}/api/wishes/${data.wish.id}/pool/qr${amount ? `?amount=${amount}` : ''}`;

  return (
    <View style={styles.card}>
      <Txt variant="bodyMedium">
        {pool.isOrganizer
          ? 'Vos coordonnées de paiement'
          : `Envoyer ${amount ? eur(amount) : 'votre part'} à ${pool.organizer.name ?? 'l’organisateur'}`}
      </Txt>
      {!pool.isOrganizer && !pool.me && (
        <Txt variant="footnote" color="text2">
          Indiquez d’abord votre participation.
        </Txt>
      )}
      {pay.payLink && (pool.isOrganizer || pool.me?.paid) && (
        <Txt variant="subhead" color="text2">
          Lien de paiement : {host}
        </Txt>
      )}
      {pay.iban && (
        <View style={{ flexDirection: 'row', gap: Space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: Space.sm }}>
            <View>
              <Txt variant="caption" color="text3">
                Titulaire
              </Txt>
              <Txt variant="subhead">{pay.holder}</Txt>
            </View>
            <Pressable
              onPress={async () => {
                await Clipboard.setStringAsync(pay.iban!.replace(/\s/g, ''));
                haptic.select();
                toast('IBAN copié');
              }}>
              <Txt variant="caption" color="text3">
                IBAN · toucher pour copier
              </Txt>
              <Txt variant="subhead" style={{ fontVariant: ['tabular-nums'] }}>
                {pay.iban}
              </Txt>
            </Pressable>
          </View>
          <View style={styles.qr}>
            <Image source={{ uri: qr, headers: authHeaders() }} style={{ width: 100, height: 100 }} cachePolicy="none" />
          </View>
        </View>
      )}
      {pay.iban && (
        <Txt variant="footnote" color="text3">
          Sur un autre appareil, scannez le QR code avec votre appli bancaire : IBAN, montant et libellé sont préremplis.
        </Txt>
      )}
    </View>
  );
}

export default function GiftPoolSheet() {
  return (
    <Sheet maxHeight="92%">
      <GiftPoolContent />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: Space.xl, paddingBottom: Space.xxl, gap: Space.xl },
  wishRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  wishImage: {
    width: 64,
    height: 64,
    borderRadius: Radius.md,
    backgroundColor: '#fff',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    gap: Space.md,
    padding: Space.lg,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  track: { height: 8, borderRadius: 4, backgroundColor: Colors.muted, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: Colors.text },
  note: { padding: Space.md, borderRadius: Radius.md, backgroundColor: Colors.muted },
  list: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  person: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  personBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  paidPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  paidPillOn: { backgroundColor: Colors.text, borderColor: Colors.text },
  organizerLinks: { flexDirection: 'row', justifyContent: 'center', gap: Space.xxl, paddingTop: Space.sm },
  qr: { padding: 6, borderRadius: Radius.md, backgroundColor: '#fff' },
});
