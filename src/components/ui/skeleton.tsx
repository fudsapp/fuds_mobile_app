/**
 * Pulsing skeleton placeholders used while screens fetch data.
 */

import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { FudsColors, FudsRadius, Spacing } from '@/constants/theme';

const BONE = 'rgba(8, 80, 65, 0.10)';

type BoneProps = {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

export function Skeleton({ width = '100%', height = 12, radius = 8, style }: BoneProps) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(1, { duration: 780, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
  }, [opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: BONE,
        },
        pulse,
        style,
      ]}
    />
  );
}

export function SkeletonCircle({ size, style }: { size: number; style?: StyleProp<ViewStyle> }) {
  return <Skeleton width={size} height={size} radius={size / 2} style={style} />;
}

export function FeaturedRowSkeleton() {
  return (
    <View style={styles.featuredRow}>
      {[0, 1, 2].map((key) => (
        <View key={key} style={styles.featuredCard}>
          <Skeleton height={92} radius={14} />
          <Skeleton height={10} width="80%" style={styles.gap6} />
          <Skeleton height={10} width="50%" />
        </View>
      ))}
    </View>
  );
}

export function VendorCardSkeleton() {
  return (
    <View style={styles.vendorCard}>
      <Skeleton height={132} radius={18} />
      <View style={styles.vendorMeta}>
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton height={14} width="70%" />
          <Skeleton height={10} width="45%" />
        </View>
        <Skeleton height={22} width={58} radius={999} />
      </View>
    </View>
  );
}

export function VendorListSkeleton({
  count = 3,
  padded = true,
}: {
  count?: number;
  padded?: boolean;
}) {
  return (
    <View style={[styles.stack, !padded && { paddingHorizontal: 0 }]}>
      {Array.from({ length: count }, (_, i) => (
        <VendorCardSkeleton key={i} />
      ))}
    </View>
  );
}

export function ProductGridSkeleton({ count = 9 }: { count?: number }) {
  const cells = Array.from({ length: count }, (_, i) => i);
  return (
    <View style={styles.grid}>
      {cells.map((key) => (
        <View key={key} style={styles.gridCell}>
          <Skeleton height={88} radius={14} />
          <Skeleton height={10} width="90%" style={styles.gap6} />
          <Skeleton height={10} width="50%" />
        </View>
      ))}
    </View>
  );
}

export function CartCardSkeleton() {
  return (
    <View style={styles.cartCard}>
      <View style={styles.row}>
        <SkeletonCircle size={36} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton height={13} width="60%" />
          <Skeleton height={10} width="35%" />
        </View>
        <Skeleton height={14} width={54} />
      </View>
      <View style={styles.cartLine}>
        <Skeleton height={48} width={48} radius={12} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton height={12} width="70%" />
          <Skeleton height={10} width="40%" />
        </View>
        <Skeleton height={28} width={72} radius={10} />
      </View>
      <View style={styles.row}>
        <Skeleton height={12} width={90} />
        <Skeleton height={36} width={140} radius={10} />
      </View>
    </View>
  );
}

export function MealSlotSkeleton() {
  return (
    <View style={styles.mealCard}>
      <View style={styles.row}>
        <Skeleton height={40} width={40} radius={12} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton height={14} width="40%" />
          <Skeleton height={10} width="55%" />
        </View>
      </View>
      <View style={styles.chipRow}>
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} height={30} width={68} radius={999} />
        ))}
      </View>
      <Skeleton height={44} radius={12} />
    </View>
  );
}

export function HomeBodySkeleton() {
  return (
    <View>
      <View style={styles.sectionHead}>
        <Skeleton height={14} width={90} />
        <Skeleton height={12} width={48} />
      </View>
      <FeaturedRowSkeleton />
      <View style={styles.sectionHead}>
        <Skeleton height={14} width={80} />
        <Skeleton height={12} width={64} />
      </View>
      <VendorListSkeleton count={3} />
    </View>
  );
}

export function OrdersScreenSkeleton() {
  return (
    <View style={styles.page}>
      <Skeleton height={22} width="40%" radius={8} />
      <Skeleton height={12} width="55%" style={styles.gap10} />
      <Skeleton height={44} radius={999} style={styles.gap16} />
      <CartCardSkeleton />
      <CartCardSkeleton />
    </View>
  );
}

export function ScheduleScreenSkeleton() {
  return (
    <View style={styles.page}>
      <Skeleton height={168} radius={28} />
      <View style={[styles.chipRow, styles.gap16]}>
        {[0, 1, 2, 3, 4, 5, 6].map((key) => (
          <Skeleton key={key} height={62} width={62} radius={16} />
        ))}
      </View>
      <Skeleton height={72} radius={16} style={styles.gap16} />
      <MealSlotSkeleton />
      <MealSlotSkeleton />
    </View>
  );
}

export function ProductRowListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: Spacing.three, paddingTop: 8 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.productRow}>
          <Skeleton height={64} width={64} radius={12} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton height={13} width="75%" />
            <Skeleton height={11} width="40%" />
          </View>
          <SkeletonCircle size={32} />
        </View>
      ))}
    </View>
  );
}

export function VendorScreenSkeleton() {
  return (
    <View>
      <Skeleton height={220} radius={0} />
      <View style={styles.page}>
        <View style={styles.vendorIdentity}>
          <SkeletonCircle size={76} />
          <View style={{ flex: 1, gap: 8, marginTop: 12 }}>
            <Skeleton height={18} width="70%" />
            <Skeleton height={12} width="45%" />
          </View>
        </View>
        <View style={[styles.chipRow, styles.gap16]}>
          <Skeleton height={32} width={96} radius={12} />
          <Skeleton height={32} width={128} radius={12} />
          <Skeleton height={32} width={88} radius={12} />
        </View>
        <View style={[styles.chipRow, styles.gap16]}>
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} height={32} width={72} radius={999} />
          ))}
        </View>
        {[0, 1, 2, 3].map((key) => (
          <View key={key} style={styles.productRow}>
            <Skeleton height={64} width={64} radius={12} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton height={13} width="75%" />
              <Skeleton height={11} width="40%" />
            </View>
            <SkeletonCircle size={32} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function PaymentScreenSkeleton() {
  return (
    <View style={styles.page}>
      <View style={styles.row}>
        <SkeletonCircle size={40} />
        <Skeleton height={16} width={120} />
        <View style={{ flex: 1 }} />
        <Skeleton height={28} width={84} radius={999} />
      </View>
      <View style={styles.summaryCard}>
        <Skeleton height={12} width={90} />
        <View style={styles.gap16}>
          <Skeleton height={12} width="80%" />
          <Skeleton height={12} width="70%" style={styles.gap10} />
          <Skeleton height={12} width="60%" style={styles.gap10} />
        </View>
        <Skeleton height={1} style={styles.gap16} />
        <View style={styles.row}>
          <Skeleton height={14} width={60} />
          <Skeleton height={16} width={80} />
        </View>
      </View>
      <Skeleton height={16} width={180} style={styles.gap16} />
      <Skeleton height={72} radius={20} />
      <Skeleton height={72} radius={20} style={styles.gap10} />
    </View>
  );
}

export function AppBootSkeleton() {
  return (
    <View style={styles.page}>
      <View style={styles.row}>
        <Skeleton height={40} width="62%" radius={999} />
        <Skeleton height={40} width={88} radius={999} />
      </View>
      <View style={[styles.chipRow, { marginTop: 28, justifyContent: 'space-between' }]}>
        {[0, 1, 2, 3, 4].map((key) => (
          <View key={key} style={{ alignItems: 'center', gap: 8 }}>
            <SkeletonCircle size={62} />
            <Skeleton height={8} width={40} />
          </View>
        ))}
      </View>
      <Skeleton height={128} radius={26} style={styles.gap16} />
      <VendorListSkeleton count={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: FudsColors.background,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    gap: 12,
  },
  stack: { gap: 14, paddingHorizontal: Spacing.three, paddingTop: 8, paddingBottom: 24 },
  gap6: { marginTop: 6 },
  gap10: { marginTop: 10 },
  gap16: { marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.three,
    marginBottom: 10,
  },
  featuredRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: Spacing.three,
  },
  featuredCard: { width: 132, gap: 8 },
  vendorCard: {
    backgroundColor: FudsColors.card,
    borderRadius: 20,
    padding: 8,
    borderWidth: 1,
    borderColor: FudsColors.border,
  },
  vendorMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 6,
    paddingVertical: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Spacing.three,
    gap: 10,
  },
  gridCell: { width: '31%', gap: 8, marginBottom: 6 },
  cartCard: {
    backgroundColor: FudsColors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: FudsColors.border,
    padding: Spacing.three,
    gap: 14,
  },
  cartLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mealCard: {
    backgroundColor: FudsColors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: FudsColors.border,
    padding: Spacing.three,
    gap: 12,
  },
  vendorIdentity: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: -36 },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  summaryCard: {
    backgroundColor: FudsColors.card,
    borderRadius: FudsRadius.xl,
    borderWidth: 1,
    borderColor: FudsColors.border,
    padding: Spacing.four,
    gap: 8,
    marginTop: 8,
  },
});
