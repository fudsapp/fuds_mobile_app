/**
 * MaintenanceScreen — shown when the superadmin has paused platform access.
 * Displays the custom maintenance message and polls automatically every 30s
 * so the app resumes as soon as access is restored.
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFudsTheme } from '@/context/theme';
import { useMaintenance } from '@/context/maintenance';

export function MaintenanceScreen() {
  const { colors } = useFudsTheme();
  const { message, recheck } = useMaintenance();

  // ── Animations ──────────────────────────────────────────────────────────────
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Fade in
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();

    // Floating icon
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -10,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Pulse glow ring
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [fadeAnim, floatAnim, pulseAnim]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <Animated.View style={[styles.content, { opacity: fadeAnim }]}>

        {/* Icon area */}
        <View style={styles.iconArea}>
          {/* Pulsing outer ring */}
          <Animated.View
            style={[
              styles.glowRing,
              {
                borderColor: colors.primary + '40',
                backgroundColor: colors.primary + '12',
                transform: [{ scale: pulseAnim }],
              },
            ]}
          />

          {/* Floating icon container */}
          <Animated.View
            style={[
              styles.iconContainer,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                transform: [{ translateY: floatAnim }],
              },
            ]}
          >
            <Text style={styles.iconEmoji}>🔧</Text>
          </Animated.View>
        </View>

        {/* Text content */}
        <View style={styles.textArea}>
          <View
            style={[
              styles.badge,
              { backgroundColor: colors.primary + '18', borderColor: colors.primary + '40' },
            ]}
          >
            <View style={[styles.badgeDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.badgeText, { color: colors.primary }]}>
              SCHEDULED MAINTENANCE
            </Text>
          </View>

          <Text style={[styles.title, { color: colors.foreground }]}>
            We'll be right back
          </Text>

          <Text style={[styles.message, { color: colors.mutedForeground }]}>
            {message}
          </Text>
        </View>

        {/* Divider */}
        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Info row */}
        <View style={styles.infoRow}>
          <InfoPill
            icon="⏱"
            label="Checking automatically"
            color={colors.mutedForeground}
            bg={colors.muted}
          />
          <InfoPill
            icon="🔒"
            label="Your data is safe"
            color={colors.mutedForeground}
            bg={colors.muted}
          />
        </View>

        {/* Retry button */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={recheck}
          style={[
            styles.retryBtn,
            { backgroundColor: colors.primary, shadowColor: colors.primary },
          ]}
        >
          <Text style={[styles.retryText, { color: colors.primaryForeground }]}>
            Check again
          </Text>
        </TouchableOpacity>

        {/* Footer */}
        <Text style={[styles.footer, { color: colors.mutedForeground }]}>
          FUDS Food Delivery · Status updates every 30 seconds
        </Text>
      </Animated.View>
    </SafeAreaView>
  );
}

// ─── Small helper ─────────────────────────────────────────────────────────────

function InfoPill({
  icon,
  label,
  color,
  bg,
}: {
  icon: string;
  label: string;
  color: string;
  bg: string;
}) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={styles.pillIcon}>{icon}</Text>
      <Text style={[styles.pillLabel, { color }]}>{label}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 20,
  },

  // Icon
  iconArea: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  glowRing: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 1.5,
  },
  iconContainer: {
    width: 88,
    height: 88,
    borderRadius: 28,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
  },
  iconEmoji: {
    fontSize: 38,
  },

  // Text
  textArea: {
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 4,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  message: {
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 300,
  },

  // Divider
  divider: {
    width: '80%',
    height: 1,
    marginVertical: 4,
  },

  // Info pills
  infoRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  pillIcon: {
    fontSize: 13,
  },
  pillLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },

  // Button
  retryBtn: {
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 4,
  },
  retryText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  // Footer
  footer: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
});
