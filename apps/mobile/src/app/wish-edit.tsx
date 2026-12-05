import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { CollectionPicker } from "@/components/collection-picker";
import { ImageChooser } from "@/components/image-chooser";
import {
  Button,
  ErrorText,
  Field,
  KeyboardDoneBar,
  Txt,
} from "@/components/primitives";
import { Sheet, useSheet } from "@/components/sheet";
import { useToast } from "@/components/toast";
import { WishOptionsEditor } from "@/components/wish-options";
import { Colors, Space } from "@/constants/theme";
import { useApi } from "@/hooks/use-api";
import { updateWish } from "@/lib/actions";
import { api, errorMessage, extractUrl } from "@/lib/api";
import { parsePriceInput } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  cleanOptions,
  sortedOptions,
  type WishOption,
} from "@/lib/wish-options";
import type {
  CollectionDetail,
  CollectionSummary,
  ScrapeResult,
  Wish,
} from "@/lib/types";

/**
 * Edit a wish: link (added later, e.g. once the product is out), photo, title, price, details, note and its
 * collection (move it to another list).
 * Saving or cancelling closes the sheet and goes straight back to the list.
 */
function WishEditContent() {
  const { id, collectionId } = useLocalSearchParams<{
    id: string;
    collectionId: string;
  }>();
  const { data } = useApi<CollectionDetail>(`/api/collections/${collectionId}`);
  const wish = data?.wishes.find((w) => w.id === id);
  if (!data || !wish) return <View style={{ height: 320 }} />;
  return (
    <EditForm
      wish={wish}
      collectionId={collectionId}
      canMove={data.role !== "viewer"}
    />
  );
}

function EditForm({
  wish,
  collectionId,
  canMove,
}: {
  wish: Wish;
  collectionId: string;
  canMove: boolean;
}) {
  const { close } = useSheet();
  const toast = useToast();
  const { data: collections } = useApi<CollectionSummary[]>("/api/collections");
  const [url, setUrl] = useState(wish.url ?? "");
  const [imageUrl, setImageUrl] = useState(wish.imageUrl ?? "");
  const [images, setImages] = useState<string[]>(
    wish.imageUrl ? [wish.imageUrl] : [],
  );
  const [reading, setReading] = useState(false);
  const lastRead = useRef(wish.url ?? "");
  const [title, setTitle] = useState(wish.title);
  const [price, setPrice] = useState(
    wish.price != null ? String(wish.price).replace(".", ",") : "",
  );
  const [note, setNote] = useState(wish.description ?? "");
  const [options, setOptions] = useState<WishOption[]>(() =>
    sortedOptions(wish.options),
  );
  const [target, setTarget] = useState(collectionId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** A new link: offer the page's photos and fill the price if it was empty (the title stays as typed). */
  async function readLink(input: string) {
    const clean = extractUrl(input);
    if (!clean || clean === lastRead.current) return;
    lastRead.current = clean;
    setUrl(clean);
    setReading(true);
    try {
      const r = await api<ScrapeResult>("/api/scrape", {
        method: "POST",
        body: { url: clean },
      });
      const found = (
        r.imageUrl && !r.images.includes(r.imageUrl)
          ? [r.imageUrl, ...r.images]
          : r.images
      ).slice(0, 12);
      setImages((cur) => [...cur, ...found.filter((i) => !cur.includes(i))]);
      if (found[0]) setImageUrl((cur) => cur || found[0]);
      if (r.price != null)
        setPrice((cur) => cur || String(r.price).replace(".", ","));
      if (r.options?.length)
        setOptions((cur) => (cur.length ? cur : r.options!));
    } catch {
      // Blocked site: the link is kept, the rest stays as it is.
    } finally {
      setReading(false);
    }
  }

  async function save() {
    if (!title.trim()) return setError("Le titre est requis.");
    setSaving(true);
    setError(null);
    try {
      const moved = target !== collectionId;
      await updateWish(wish.id, {
        title: title.trim(),
        url: extractUrl(url) ?? (url.trim() || null),
        imageUrl: imageUrl || null,
        price: parsePriceInput(price),
        description: note.trim() || null,
        options: cleanOptions(options),
        ...(moved && { collectionId: target }),
      });
      haptic.success();
      const name = collections?.find((c) => c.id === target)?.name;
      toast(
        moved && name
          ? `Déplacé dans « ${name} »`
          : "Modifications enregistrées",
      );
      close();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    // Fields scroll, Annuler / Enregistrer stay pinned at the bottom of the sheet (above the keyboard too).
    <View style={{ flexShrink: 1 }}>
      <KeyboardDoneBar />
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <Txt variant="title2">Modifier</Txt>
        <Field
          label="Lien du produit (optionnel)"
          value={url}
          onChangeText={setUrl}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onEndEditing={() => void readLink(url)}
          right={
            reading ? <ActivityIndicator color={Colors.text2} /> : undefined
          }
        />
        <ImageChooser
          images={images}
          value={imageUrl}
          onChange={setImageUrl}
          onImagesChange={setImages}
        />
        <Field
          label="Titre"
          value={title}
          onChangeText={setTitle}
          multiline
          style={{ minHeight: 0 }}
        />
        <Field
          label="Prix"
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          placeholder="0,00"
          right={<Txt color="text3">€</Txt>}
        />
        <WishOptionsEditor value={options} onChange={setOptions} />
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Un détail en plus…"
          multiline
        />
        {canMove && (
          <CollectionPicker
            collections={collections}
            value={target}
            onChange={setTarget}
          />
        )}
        <ErrorText message={error} />
      </ScrollView>
      <View style={styles.footer}>
        <Button
          title="Annuler"
          variant="outline"
          onPress={() => close()}
          style={{ flex: 1 }}
        />
        <Button
          title="Enregistrer"
          onPress={() => void save()}
          loading={saving}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Space.xl,
    paddingTop: Space.md,
    paddingBottom: Space.xl,
    gap: Space.lg,
  },
  footer: {
    flexDirection: "row",
    gap: Space.sm,
    paddingHorizontal: Space.xl,
    paddingTop: Space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.bg,
  },
});

export default function WishEditScreen() {
  return (
    <Sheet>
      <WishEditContent />
    </Sheet>
  );
}
