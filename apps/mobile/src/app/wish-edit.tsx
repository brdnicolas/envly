import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { CollectionPicker } from '@/components/collection-picker';
import { Button, ErrorText, Field, Txt } from '@/components/primitives';
import { Sheet, useSheet } from '@/components/sheet';
import { useToast } from '@/components/toast';
import { WishOptionsEditor } from '@/components/wish-options';
import { Space } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { updateWish } from '@/lib/actions';
import { errorMessage } from '@/lib/api';
import { parsePriceInput } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { cleanOptions, sortedOptions, type WishOption } from '@/lib/wish-options';
import type { CollectionDetail, CollectionSummary, Wish } from '@/lib/types';

/**
 * Edit a wish: title, price, note and its collection (move it to another list).
 * Saving or cancelling closes the sheet and goes straight back to the list.
 */
function WishEditContent() {
  const { id, collectionId } = useLocalSearchParams<{ id: string; collectionId: string }>();
  const { data } = useApi<CollectionDetail>(`/api/collections/${collectionId}`);
  const wish = data?.wishes.find((w) => w.id === id);
  if (!data || !wish) return <View style={{ height: 320 }} />;
  return <EditForm wish={wish} collectionId={collectionId} canMove={data.role !== 'viewer'} />;
}

function EditForm({ wish, collectionId, canMove }: { wish: Wish; collectionId: string; canMove: boolean }) {
  const { close } = useSheet();
  const toast = useToast();
  const { data: collections } = useApi<CollectionSummary[]>('/api/collections');
  const [title, setTitle] = useState(wish.title);
  const [price, setPrice] = useState(wish.price != null ? String(wish.price).replace('.', ',') : '');
  const [note, setNote] = useState(wish.description ?? '');
  const [options, setOptions] = useState<WishOption[]>(() => sortedOptions(wish.options));
  const [target, setTarget] = useState(collectionId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!title.trim()) return setError('Le titre est requis.');
    setSaving(true);
    setError(null);
    try {
      const moved = target !== collectionId;
      await updateWish(wish.id, {
        title: title.trim(),
        price: parsePriceInput(price),
        description: note.trim() || null,
        options: cleanOptions(options),
        ...(moved && { collectionId: target }),
      });
      haptic.success();
      const name = collections?.find((c) => c.id === target)?.name;
      toast(moved && name ? `Déplacé dans « ${name} »` : 'Modifications enregistrées');
      close();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Txt variant="title2">Modifier</Txt>
      <Field label="Titre" value={title} onChangeText={setTitle} multiline style={{ minHeight: 0 }} />
      <Field label="Prix" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0,00" right={<Txt color="text3">€</Txt>} />
      <WishOptionsEditor value={options} onChange={setOptions} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Un détail en plus…" multiline />
      {canMove && <CollectionPicker collections={collections} value={target} onChange={setTarget} />}
      <ErrorText message={error} />
      <View style={{ flexDirection: 'row', gap: Space.sm }}>
        <Button title="Annuler" variant="outline" onPress={() => close()} style={{ flex: 1 }} />
        <Button title="Enregistrer" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Space.xl, paddingTop: Space.md, paddingBottom: Space.md, gap: Space.lg },
});

export default function WishEditScreen() {
  return (
    <Sheet>
      <WishEditContent />
    </Sheet>
  );
}
