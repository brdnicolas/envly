import { StyleSheet, View } from 'react-native';

import { Icon, Icons } from '@/components/icon';
import { Avatar, Txt } from '@/components/primitives';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { formatPrice } from '@/lib/api';
import type { PoolSummary } from '@/lib/types';

/** Group gift on list cards and in the wish detail (friends only). Same look on the website: components/gift-pool-summary.tsx. */

export const poolPercent = (p: PoolSummary) => (p.target ? Math.min(100, Math.round((p.collected / p.target) * 100)) : 0);

/** Label for the main button: what the group gift is to me. */
export const poolAction = (p: PoolSummary) =>
  p.mine === 'organizer' ? 'Gérer la cagnotte' : p.mine === 'participant' ? 'Ma participation' : p.closed ? 'Voir la cagnotte' : 'Participer';

export function PoolProgress({ pool, track = 'rgba(255,255,255,0.12)' }: { pool: PoolSummary; track?: string }) {
  return (
    <View style={[styles.track, { backgroundColor: track }]}>
      <View style={[styles.fill, { width: `${poolPercent(pool)}%` }]} />
    </View>
  );
}

/** Card badge: "Cadeau commun · 45 %". */
export function PoolBadge({ pool }: { pool: PoolSummary }) {
  return (
    <View style={styles.badge}>
      <Icon name={Icons.people} size={10} color="#FFFFFF" weight="semibold" />
      <Txt variant="micro" numberOfLines={1} style={styles.badgeLabel}>
        Cadeau commun{pool.target ? ` · ${poolPercent(pool)} %` : ''}
      </Txt>
    </View>
  );
}

/** Wish detail: who runs it, how far it got. */
export function PoolCard({ pool }: { pool: PoolSummary }) {
  const organizer = pool.mine === 'organizer' ? 'vous' : (pool.organizer.name ?? 'un proche');
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Avatar uri={pool.organizer.image} name={pool.organizer.name} size={32} />
        <View style={{ flex: 1 }}>
          <Txt variant="callout">Cadeau commun</Txt>
          <Txt variant="footnote" color="text2" numberOfLines={1}>
            Organisé par {organizer}
          </Txt>
        </View>
      </View>
      <View style={{ gap: Space.sm }}>
        <View style={styles.amounts}>
          <Txt variant="headline">{formatPrice(pool.collected) ?? `${pool.collected} €`}</Txt>
          {pool.target != null && (
            <Txt variant="subhead" color="text2">
              sur {formatPrice(pool.target)}
            </Txt>
          )}
        </View>
        {pool.target != null && <PoolProgress pool={pool} />}
        <Txt variant="footnote" color="text3">
          {pool.closed
            ? 'Cagnotte clôturée'
            : pool.participants === 0
              ? 'Soyez le premier à participer'
              : `${pool.participants} participant${pool.participants > 1 ? 's' : ''}`}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: '#FFFFFF' },
  badge: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  badgeLabel: { flexShrink: 1, color: '#FFFFFF', fontFamily: Fonts.medium },
  card: {
    gap: Space.md,
    padding: Space.lg,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  amounts: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
});
