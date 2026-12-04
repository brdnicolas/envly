import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Txt } from '@/components/primitives';
import { useToast } from '@/components/toast';
import { Colors, Radius, Space } from '@/constants/theme';
import { errorMessage } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { pickAndUploadImage } from '@/lib/pick-image';

/**
 * Picks the wish's photo: one of the images found on the product page, or one from the phone.
 * Tapping the selected image again removes it (no photo).
 */
export function ImageChooser({
  images,
  value,
  onChange,
  onImagesChange,
  hint,
}: {
  images: string[];
  value: string;
  onChange: (url: string) => void;
  onImagesChange: (images: string[]) => void;
  hint?: string | null;
}) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);

  async function addPhoto() {
    setUploading(true);
    try {
      const url = await pickAndUploadImage();
      if (!url) return;
      haptic.success();
      onImagesChange([url, ...images.filter((i) => i !== url)]);
      onChange(url);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  return (
    <View style={{ gap: Space.sm }}>
      <Txt variant="callout">Photo</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.sm }}>
        <Pressable
          onPress={() => void addPhoto()}
          disabled={uploading}
          accessibilityRole="button"
          accessibilityLabel="Choisir une photo"
          style={({ pressed }) => [styles.thumb, styles.add, pressed && { opacity: 0.6 }]}>
          {uploading ? (
            <ActivityIndicator color={Colors.text2} />
          ) : (
            <>
              <Icon name={Icons.photo} size={22} color={Colors.text2} />
              <Txt variant="caption" color="text2">
                Ma photo
              </Txt>
            </>
          )}
        </Pressable>
        {images.map((img) => {
          const selected = img === value;
          return (
            <Pressable
              key={img}
              onPress={() => {
                haptic.select();
                onChange(selected ? '' : img);
              }}
              style={[styles.thumb, { borderColor: selected ? Colors.text : Colors.border }]}>
              <Image alt="" source={img} style={StyleSheet.absoluteFill} contentFit="cover" />
              {selected && (
                <View style={styles.check}>
                  <Icon name={Icons.check} size={11} color={Colors.onPrimary} weight="bold" />
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      {hint ? (
        <Txt variant="footnote" color="text3">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 96, height: 96, borderRadius: Radius.md, overflow: 'hidden', borderWidth: 2, backgroundColor: '#FFFFFF' },
  add: { backgroundColor: Colors.card, borderColor: Colors.border, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  check: { position: 'absolute', right: 6, top: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
});
