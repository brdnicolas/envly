import { Button, Divider, Host, Image, Menu } from '@expo/ui/swift-ui';
import { contentShape, frame, shapes } from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { Icons } from '@/components/icon';
import { IconButton } from '@/components/primitives';
import { Colors } from '@/constants/theme';
import { actionSheet } from '@/lib/actions';

export type MenuItem = {
  label: string;
  /** SF Symbol */
  icon: string;
  onPress: () => void;
  destructive?: boolean;
};

/** The actions of a collection, grouped: edit · share · visibility · delete. Owner-only items are dropped for others. */
export function collectionActions(
  c: { isPublic: boolean; shareKey?: string | null },
  isOwner: boolean,
  h: {
    edit: () => void;
    share: () => void;
    story?: () => void;
    copyLink?: () => void;
    /** Private list shared by link: copy / replace / turn off the link. */
    privateLink?: () => void;
    togglePublic: () => void;
    remove: () => void;
  }
): MenuItem[][] {
  return [
    isOwner ? [{ label: 'Modifier', icon: 'pencil', onPress: h.edit }] : [],
    [
      { label: 'Partager', icon: 'square.and.arrow.up', onPress: h.share },
      ...(h.story && c.isPublic ? [{ label: 'Partager en story', icon: 'photo.on.rectangle', onPress: h.story }] : []),
      ...(h.copyLink && c.isPublic ? [{ label: 'Copier le lien', icon: 'link', onPress: h.copyLink }] : []),
      ...(h.privateLink && isOwner && !c.isPublic && c.shareKey ? [{ label: 'Lien privé', icon: 'link', onPress: h.privateLink }] : []),
    ],
    isOwner
      ? [
          c.isPublic
            ? { label: 'Rendre privée', icon: 'lock', onPress: h.togglePublic }
            : { label: 'Rendre publique', icon: 'globe', onPress: h.togglePublic },
        ]
      : [],
    isOwner ? [{ label: 'Supprimer', icon: 'trash', destructive: true, onPress: h.remove }] : [],
  ];
}

/**
 * "…" button that opens a native pull-down menu anchored to it (iOS),
 * like Photos or Notes. Groups are separated by a divider.
 */
export function CollectionMenu({ groups, size = 36 }: { groups: MenuItem[][]; size?: number }) {
  // Apple's minimum touch target. The thin "…" glyph alone is only ~18×5 pt.
  const target = Math.max(size, 44);
  const visible = groups.filter((g) => g.length > 0);

  if (Platform.OS !== 'ios') {
    return (
      <IconButton
        icon={Icons.more}
        label="Options"
        size={size}
        onPress={() => actionSheet(undefined, visible.flat().map((i) => ({ label: i.label, destructive: i.destructive, onPress: i.onPress })))}
      />
    );
  }

  return (
    // The whole square opens the menu: the label fills it (frame + contentShape), so no tap
    // lands on the wrapper. The wrapper still claims stray touches so a parent card never opens.
    <View
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      style={{ width: target, height: target, margin: (size - target) / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Host style={{ width: target, height: target }}>
        <Menu
          label={
            <Image
              systemName="ellipsis"
              size={Math.round(size * 0.5)}
              color={Colors.text}
              modifiers={[frame({ width: target, height: target }), contentShape(shapes.rectangle())]}
            />
          }>
          {visible.map((group, gi) => [
            gi > 0 ? <Divider key={`d${gi}`} /> : null,
            ...group.map((item) => (
              <Button
                key={item.label}
                label={item.label}
                systemImage={item.icon as never}
                role={item.destructive ? 'destructive' : undefined}
                onPress={item.onPress}
              />
            )),
          ])}
        </Menu>
      </Host>
    </View>
  );
}

/** Open the edit sheet for a collection. */
export function editCollection(c: { id: string; name: string; description: string | null; isPublic: boolean; showReserved?: boolean; eventDate?: string | null }) {
  router.push({
    pathname: '/new-collection',
    params: { id: c.id, name: c.name, description: c.description ?? '', isPublic: String(c.isPublic), showReserved: String(!!c.showReserved), eventDate: c.eventDate ? c.eventDate.slice(0, 10) : '' },
  });
}
