/**
 * Live Ongoing Order Tracking Screen
 * Shows:
 * - Live Waymorphic Positron map (MapLibre GL JS) with vendor -> user street route line
 * - Distance (km), preparation minutes, delivery minutes, and live preparation status
 * - Order items & vendor details (polls every 10s while ongoing)
 */

import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FudsColors, FudsRadius, FudsShadow, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import {
  browseApi,
  ordersApi,
  type OrderRead,
  type VendorWithProducts,
} from '@/lib/api';
import { safeGoBack } from '@/lib/navigation';

type LatLng = { latitude: number; longitude: number };

const DEFAULT_LAGOS: LatLng = { latitude: 6.5244, longitude: 3.3792 };
const DEFAULT_VENDOR_FALLBACK: LatLng = { latitude: 6.4474, longitude: 3.4723 };

function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

async function geocodeAddress(address: string | null | undefined): Promise<LatLng | null> {
  if (!address || !address.trim()) return null;
  const query = address.toLowerCase().includes('lagos') || address.toLowerCase().includes('nigeria')
    ? address.trim()
    : `${address.trim()}, Lagos, Nigeria`;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
    );
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const lat = Number(rows[0].lat);
        const lon = Number(rows[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return { latitude: lat, longitude: lon };
        }
      }
    }
  } catch {
    // Ignore geocode network errors
  }

  if (Platform.OS !== 'web') {
    try {
      const res = await Location.geocodeAsync(query);
      if (res.length > 0) {
        return { latitude: res[0].latitude, longitude: res[0].longitude };
      }
    } catch {
      // Ignore native geocode errors
    }
  }
  return null;
}

async function fetchStreetRoute(
  from: LatLng,
  to: LatLng,
): Promise<{ coords: [number, number][]; distanceKm: number; durationMins: number }> {
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${from.longitude},${from.latitude};${to.longitude},${to.latitude}` +
      `?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        return {
          coords,
          distanceKm: Math.max(0.2, Number(route.distance || 0) / 1000),
          durationMins: Math.max(3, Math.round(Number(route.duration || 0) / 60)),
        };
      }
    }
  } catch {
    // Fall back to straight-line estimate
  }
  const km = Math.max(0.4, haversineKm(from, to));
  return {
    coords: [
      [from.longitude, from.latitude],
      [to.longitude, to.latitude],
    ],
    distanceKm: km,
    durationMins: Math.max(5, Math.round((km / 24) * 60)),
  };
}

function getPreparationMeta(status: string, itemCount: number) {
  const s = (status || '').toLowerCase();
  const basePrep = Math.min(28, 12 + Math.max(0, itemCount - 1) * 3);
  if (s === 'delivered' || s === 'completed') {
    return { step: 4, label: 'Delivered', detail: 'Your order has arrived.', prepMins: 0 };
  }
  if (s === 'out_for_delivery' || s === 'in_transit') {
    return { step: 3, label: 'On the way to you', detail: 'Rider picked up your order from the vendor.', prepMins: 0 };
  }
  if (s === 'ready') {
    return { step: 2, label: 'Ready for pickup', detail: 'Packed and waiting for rider handoff.', prepMins: 0 };
  }
  if (s === 'preparing') {
    return { step: 1, label: 'Vendor is preparing your food', detail: 'Kitchen is actively cooking and packing.', prepMins: Math.max(6, Math.round(basePrep * 0.6)) };
  }
  return { step: 0, label: 'Order confirmed', detail: 'Sent to the vendor kitchen to begin prep.', prepMins: basePrep };
}

function buildTrackingMapHtml(params: {
  vendorCoords: LatLng;
  userCoords: LatLng;
  riderCoords?: LatLng | null;
  routeCoords: [number, number][];
  vendorName: string;
  riderName?: string | null;
}): string {
  const safeVendor = params.vendorName.replace(/['"<>&]/g, '');
  const safeRider = (params.riderName || 'Rider').replace(/['"<>&]/g, '');
  const routeJson = JSON.stringify(params.routeCoords);
  const riderJson = params.riderCoords
    ? `[${params.riderCoords.longitude}, ${params.riderCoords.latitude}]`
    : 'null';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.css" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; background: #F1EFE8; font-family: system-ui, -apple-system, sans-serif; }
    .pin-wrap { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .pin-tag {
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      color: #FFFFFF;
      background: #085041;
      box-shadow: 0 3px 10px rgba(8,80,65,0.28);
      white-space: nowrap;
    }
    .pin-tag.user { background: #1D9E75; }
    .pin-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      border: 3px solid #FFFFFF;
      background: #085041;
      box-shadow: 0 3px 8px rgba(0,0,0,0.28);
    }
    .pin-dot.user { background: #1D9E75; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const vendorLngLat = [${params.vendorCoords.longitude}, ${params.vendorCoords.latitude}];
    const userLngLat = [${params.userCoords.longitude}, ${params.userCoords.latitude}];
    const riderLngLat = ${riderJson};
    const routeCoords = ${routeJson};

    const map = new maplibregl.Map({
      container: 'map',
      style: 'https://tiles.waymorphic.com/styles/positron',
      center: riderLngLat || vendorLngLat,
      zoom: 12,
      attributionControl: false,
    });

    map.on('load', () => {
      map.addSource('delivery-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: routeCoords },
        },
      });

      map.addLayer({
        id: 'delivery-route-casing',
        type: 'line',
        source: 'delivery-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#085041', 'line-width': 7, 'line-opacity': 0.35 },
      });

      map.addLayer({
        id: 'delivery-route-line',
        type: 'line',
        source: 'delivery-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#1D9E75', 'line-width': 4 },
      });

      const bounds = new maplibregl.LngLatBounds();
      routeCoords.forEach((c) => bounds.extend(c));
      bounds.extend(riderLngLat || vendorLngLat);
      bounds.extend(userLngLat);
      map.fitBounds(bounds, { padding: 52, maxZoom: 15, duration: 0 });
    });

    if (riderLngLat) {
      const rEl = document.createElement('div');
      rEl.className = 'pin-wrap';
      rEl.innerHTML = '<div class="pin-tag">${safeRider}</div><div class="pin-dot"></div>';
      new maplibregl.Marker({ element: rEl, anchor: 'bottom' }).setLngLat(riderLngLat).addTo(map);
    } else {
      const vEl = document.createElement('div');
      vEl.className = 'pin-wrap';
      vEl.innerHTML = '<div class="pin-tag">${safeVendor || 'Vendor'}</div><div class="pin-dot"></div>';
      new maplibregl.Marker({ element: vEl, anchor: 'bottom' }).setLngLat(vendorLngLat).addTo(map);
    }

    const uEl = document.createElement('div');
    uEl.className = 'pin-wrap';
    uEl.innerHTML = '<div class="pin-tag user">You</div><div class="pin-dot user"></div>';
    new maplibregl.Marker({ element: uEl, anchor: 'bottom' }).setLngLat(userLngLat).addTo(map);
  </script>
</body>
</html>`;
}

const PREP_STEPS = [
  { key: 'confirmed', label: 'Confirmed', icon: 'checkmark-circle' as const },
  { key: 'preparing', label: 'Preparing', icon: 'restaurant' as const },
  { key: 'ready', label: 'Ready', icon: 'bag-check' as const },
  { key: 'out_for_delivery', label: 'On the way', icon: 'bicycle' as const },
];

export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { user } = useAuth();

  const [order, setOrder] = useState<OrderRead | null>(null);
  const [vendor, setVendor] = useState<VendorWithProducts | null>(null);
  const [vendorCoords, setVendorCoords] = useState<LatLng>(DEFAULT_VENDOR_FALLBACK);
  const [userCoords, setUserCoords] = useState<LatLng>(DEFAULT_LAGOS);
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([
    [DEFAULT_VENDOR_FALLBACK.longitude, DEFAULT_VENDOR_FALLBACK.latitude],
    [DEFAULT_LAGOS.longitude, DEFAULT_LAGOS.latitude],
  ]);
  const [distanceKm, setDistanceKm] = useState<number>(4.2);
  const [deliveryMins, setDeliveryMins] = useState<number>(15);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);

  const NativeWebView = useMemo(() => {
    if (Platform.OS === 'web') return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('react-native-webview').WebView as React.ComponentType<any>;
    } catch {
      return null;
    }
  }, []);

  const loadOrderAndRoute = useCallback(async () => {
    const id = Number(orderId);
    if (!Number.isFinite(id)) {
      setError('Invalid order ID.');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const ord = await ordersApi.getOrder(id);
      setOrder(ord);
      setLastCheckedAt(new Date());

      const vendorId = ord.vendor_id ?? ord.items?.[0]?.vendor_id ?? null;
      let loadedVendor: VendorWithProducts | null = null;
      if (vendorId) {
        loadedVendor = await browseApi.getVendor(vendorId).catch(() => null);
        setVendor(loadedVendor);
      }

      const [vLoc, uLoc] = await Promise.all([
        geocodeAddress(loadedVendor?.address),
        geocodeAddress(user?.address),
      ]);

      let resolvedUser = uLoc;
      if (!resolvedUser && Platform.OS !== 'web') {
        try {
          const perm = await Location.getForegroundPermissionsAsync();
          if (perm.granted) {
            const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            resolvedUser = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          }
        } catch {
          // Keep default
        }
      }

      const finalUser = resolvedUser ?? DEFAULT_LAGOS;
      const finalVendor = vLoc ?? DEFAULT_VENDOR_FALLBACK;
      setVendorCoords(finalVendor);
      setUserCoords(finalUser);

      const pickedUp = ['out_for_delivery', 'in_transit'].includes((ord.status || '').toLowerCase());
      const origin =
        pickedUp && ord.rider_lat != null && ord.rider_lng != null
          ? { latitude: ord.rider_lat, longitude: ord.rider_lng }
          : finalVendor;
      const route = await fetchStreetRoute(origin, finalUser);
      setRouteCoords(route.coords);
      setDistanceKm(route.distanceKm);
      setDeliveryMins(route.durationMins);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load order tracking.');
    } finally {
      setLoading(false);
    }
  }, [orderId, user]);

  const refreshOrderStatus = useCallback(async () => {
    const id = Number(orderId);
    if (!Number.isFinite(id)) return;
    try {
      const ord = await ordersApi.getOrder(id);
      setOrder(ord);
      setLastCheckedAt(new Date());
      const pickedUp = ['out_for_delivery', 'in_transit'].includes((ord.status || '').toLowerCase());
      if (pickedUp && ord.rider_lat != null && ord.rider_lng != null) {
        const route = await fetchStreetRoute(
          { latitude: ord.rider_lat, longitude: ord.rider_lng },
          userCoords,
        );
        setRouteCoords(route.coords);
        setDistanceKm(route.distanceKm);
        setDeliveryMins(route.durationMins);
      }
    } catch {
      // Keep current state if a background poll fails transiently
    }
  }, [orderId, userCoords]);

  const isTerminalStatus = useMemo(() => {
    const s = (order?.status ?? '').toLowerCase();
    return s === 'delivered' || s === 'completed' || s === 'cancelled' || s === 'canceled';
  }, [order?.status]);

  useEffect(() => {
    const initial = setTimeout(() => {
      void loadOrderAndRoute();
    }, 0);
    return () => {
      clearTimeout(initial);
    };
  }, [loadOrderAndRoute]);

  useEffect(() => {
    if (isTerminalStatus) return;
    const interval = setInterval(() => {
      void refreshOrderStatus();
    }, 5000);
    return () => {
      clearInterval(interval);
    };
  }, [isTerminalStatus, refreshOrderStatus]);

  const itemCount = useMemo(
    () => (order?.items ?? []).reduce((sum, item) => sum + (item.quantity || 1), 0),
    [order],
  );
  const prepMeta = useMemo(
    () => getPreparationMeta(order?.status ?? 'confirmed', itemCount),
    [order?.status, itemCount],
  );
  const totalEtaMins = prepMeta.prepMins + (prepMeta.step >= 4 ? 0 : deliveryMins);

  const isScheduledOrder = useMemo(
    () =>
      order?.order_type === 'schedule' ||
      Boolean(order?.items?.some((i) => i.meal_type || i.delivery_date || i.delivery_time)),
    [order],
  );

  const scheduleSlots = useMemo(() => {
    if (!order?.items?.length || !isScheduledOrder) return [];
    const groups = new Map<
      string,
      {
        key: string;
        date: string;
        mealType: string;
        deliveryTime: string | null;
        sortMs: number;
        items: typeof order.items;
      }
    >();
    for (const item of order.items) {
      const dateStr = item.delivery_date || (item.delivery_time ? item.delivery_time.slice(0, 10) : '');
      const mealType = (item.meal_type || 'scheduled').toLowerCase();
      const dtStr = item.delivery_time || order.delivery_time || null;
      const key = `${dateStr}|${mealType}|${dtStr ?? ''}`;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(key, {
          key,
          date: dateStr,
          mealType,
          deliveryTime: dtStr,
          sortMs: dtStr ? new Date(dtStr).getTime() : Number.MAX_SAFE_INTEGER,
          items: [item],
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => a.sortMs - b.sortMs);
  }, [order, isScheduledOrder]);

  const nextScheduledSlot = useMemo(() => {
    if (!scheduleSlots.length) return null;
    const now = Date.now();
    return scheduleSlots.find((s) => s.sortMs >= now) ?? scheduleSlots[0];
  }, [scheduleSlots]);

  const isFutureScheduled = useMemo(() => {
    if (!isScheduledOrder || !nextScheduledSlot?.deliveryTime) return false;
    return new Date(nextScheduledSlot.deliveryTime).getTime() - Date.now() > 60 * 60 * 1000;
  }, [isScheduledOrder, nextScheduledSlot]);

  const headerPillText = useMemo(() => {
    if (prepMeta.step >= 4) return 'Arrived';
    if (isScheduledOrder && isFutureScheduled && nextScheduledSlot?.deliveryTime) {
      const d = new Date(nextScheduledSlot.deliveryTime);
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    return totalEtaMins > 0 ? `${totalEtaMins} min` : 'Arrived';
  }, [prepMeta.step, isScheduledOrder, isFutureScheduled, nextScheduledSlot, totalEtaMins]);

  const riderPickedUp = useMemo(
    () => ['out_for_delivery', 'in_transit'].includes((order?.status ?? '').toLowerCase()),
    [order?.status],
  );

  const activeRiderCoords = useMemo<LatLng | null>(() => {
    if (!riderPickedUp || order?.rider_lat == null || order?.rider_lng == null) return null;
    return { latitude: order.rider_lat, longitude: order.rider_lng };
  }, [riderPickedUp, order?.rider_lat, order?.rider_lng]);

  const mapHtml = useMemo(
    () =>
      buildTrackingMapHtml({
        vendorCoords,
        userCoords,
        riderCoords: activeRiderCoords,
        routeCoords,
        vendorName: vendor?.business_name || order?.items?.[0]?.vendor_name || 'Vendor',
        riderName: order?.rider_name,
      }),
    [vendorCoords, userCoords, activeRiderCoords, routeCoords, vendor?.business_name, order?.items, order?.rider_name],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => safeGoBack('/(app)/(tabs)/orders')} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={20} color={FudsColors.foreground} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Order #{orderId}</Text>
          <Text style={styles.headerSubtitle}>
            {isScheduledOrder ? '111 scheduled meal delivery' : 'Live delivery & kitchen status'}
          </Text>
        </View>
        <View style={styles.etaPill}>
          <Text style={styles.etaPillText}>{headerPillText}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={FudsColors.primary} />
          <Text style={styles.loadingText}>Loading live route &amp; kitchen status…</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await loadOrderAndRoute();
                setRefreshing(false);
              }}
              tintColor={FudsColors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Waymorphic Street Route Map */}
          <View style={styles.mapCard}>
            <View style={styles.mapFrame}>
              {Platform.OS === 'web' ? (
                React.createElement('iframe', {
                  srcDoc: mapHtml,
                  title: `Order #${orderId} route map`,
                  style: { width: '100%', height: '100%', border: 'none' },
                })
              ) : NativeWebView ? (
                <NativeWebView
                  originWhitelist={['*']}
                  source={{ html: mapHtml, baseUrl: 'https://tiles.waymorphic.com' }}
                  style={{ flex: 1, backgroundColor: '#EAF3EE' }}
                  javaScriptEnabled
                  domStorageEnabled
                  mixedContentMode="always"
                  scrollEnabled={false}
                />
              ) : (
                <View style={styles.mapFallback}>
                  <Ionicons name="map-outline" size={30} color={FudsColors.primary} />
                  <Text style={styles.mapFallbackText}>
                    Route: {distanceKm.toFixed(1)} km · ~{deliveryMins} mins
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.mapStatsBar}>
              <View style={styles.statItem}>
                <Text style={styles.statLabel}>{riderPickedUp ? 'RIDER TO YOU' : 'DISTANCE'}</Text>
                <Text style={styles.statValue}>{distanceKm.toFixed(1)} km</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statLabel}>PREP TIME</Text>
                <Text style={styles.statValue}>
                  {prepMeta.prepMins > 0 ? `${prepMeta.prepMins} mins` : 'Done'}
                </Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statLabel}>DELIVERY</Text>
                <Text style={styles.statValue}>{deliveryMins} mins</Text>
              </View>
            </View>
          </View>

          {/* Vendor Preparation Status */}
          <View style={styles.card}>
            <View style={styles.statusTopRow}>
              <Text style={[styles.eyebrow, { marginBottom: 0 }]}>PREPARATION &amp; DELIVERY</Text>
              {/* {!isTerminalStatus && (
                <View style={styles.liveChip}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveChipText}>
                    Live · 5s{lastCheckedAt ? ` · ${lastCheckedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}
                  </Text>
                </View>
              )} */}
            </View>
            <Text style={[styles.statusHeadline, { marginTop: 8 }]}>
              {isScheduledOrder && isFutureScheduled && prepMeta.step === 0 && nextScheduledSlot?.deliveryTime
                ? `Scheduled for ${new Date(nextScheduledSlot.deliveryTime).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
                : prepMeta.label}
            </Text>
            <Text style={styles.statusDetail}>
              {isScheduledOrder && isFutureScheduled && prepMeta.step === 0
                ? 'Vendor will begin preparing your meal closer to your scheduled delivery window.'
                : prepMeta.detail}
            </Text>

            <View style={styles.stepsRow}>
              {PREP_STEPS.map((st, idx) => {
                const done = idx <= prepMeta.step;
                return (
                  <View key={st.key} style={styles.stepCol}>
                    <View style={[styles.stepCircle, done && styles.stepCircleDone]}>
                      <Ionicons
                        name={st.icon}
                        size={15}
                        color={done ? FudsColors.primaryForeground : FudsColors.mutedForeground}
                      />
                    </View>
                    <Text style={[styles.stepLabel, done && styles.stepLabelDone]}>
                      {st.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Locations & Items */}
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ROUTE DETAILS</Text>
            <View style={styles.routeLine}>
              <Ionicons name="storefront-outline" size={18} color={FudsColors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.routeTitle}>
                  {vendor?.business_name || order?.items?.[0]?.vendor_name || 'Vendor'}
                </Text>
                <Text style={styles.routeAddr}>{vendor?.address || 'Lagos'}</Text>
              </View>
            </View>
            {order?.rider_name && (
              <View style={[styles.routeLine, { marginTop: 12 }]}>
                <Ionicons name="bicycle-outline" size={18} color={FudsColors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.routeTitle}>Rider: {order.rider_name}</Text>
                  <Text style={styles.routeAddr}>
                    {riderPickedUp
                      ? `${distanceKm.toFixed(1)} km from you${order.rider_phone ? ` · ${order.rider_phone}` : ''}`
                      : order.rider_phone || 'Assigned to your delivery'}
                  </Text>
                </View>
              </View>
            )}
            <View style={[styles.routeLine, { marginTop: 12 }]}>
              <Ionicons name="location-outline" size={18} color={FudsColors.foreground} />
              <View style={{ flex: 1 }}>
                <Text style={styles.routeTitle}>Your delivery address</Text>
                <Text style={styles.routeAddr}>{user?.address || 'Current location'}</Text>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.eyebrow}>
              {isScheduledOrder ? 'SCHEDULED SLOTS & ITEMS' : 'ORDER ITEMS'}
            </Text>
            {isScheduledOrder && scheduleSlots.length > 0 ? (
              scheduleSlots.map((slot) => {
                const slotDateLabel = slot.deliveryTime
                  ? new Date(slot.deliveryTime).toLocaleString([], {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : slot.date || 'Scheduled';
                return (
                  <View key={slot.key} style={styles.scheduleSlotBlock}>
                    <View style={styles.scheduleSlotHeader}>
                      <View style={styles.scheduleMealPill}>
                        <Text style={styles.scheduleMealPillText}>
                          {slot.mealType.toUpperCase()}
                        </Text>
                      </View>
                      <Text style={styles.scheduleSlotTime}>{slotDateLabel}</Text>
                    </View>
                    {slot.items.map((item) => (
                      <View key={item.id} style={styles.itemRow}>
                        <Text style={styles.itemName}>
                          {item.product_name ?? `Item #${item.product_id}`} × {item.quantity}
                          {item.vendor_name ? ` · ${item.vendor_name}` : ''}
                        </Text>
                        <Text style={styles.itemPrice}>
                          ₦{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                        </Text>
                      </View>
                    ))}
                  </View>
                );
              })
            ) : (
              (order?.items ?? []).map((item) => (
                <View key={item.id} style={styles.itemRow}>
                  <Text style={styles.itemName}>
                    {item.product_name ?? `Item #${item.product_id}`} × {item.quantity}
                  </Text>
                  <Text style={styles.itemPrice}>
                    ₦{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                  </Text>
                </View>
              ))
            )}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>
                ₦{Number(order?.total_price ?? 0).toLocaleString()}
              </Text>
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: FudsColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: FudsColors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: FudsColors.card,
    borderWidth: 1,
    borderColor: FudsColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '800', color: FudsColors.foreground },
  headerSubtitle: { fontSize: 11, color: FudsColors.mutedForeground },
  etaPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: FudsColors.primary,
  },
  etaPillText: { fontSize: 12, fontWeight: '800', color: FudsColors.primaryForeground },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  loadingText: { fontSize: 13, color: FudsColors.mutedForeground },
  errorText: { fontSize: 14, color: FudsColors.destructive, fontWeight: '600', textAlign: 'center' },
  scrollContent: { padding: Spacing.three, gap: Spacing.three, paddingBottom: 40 },
  mapCard: {
    borderRadius: FudsRadius.lg,
    overflow: 'hidden',
    backgroundColor: FudsColors.card,
    borderWidth: 1,
    borderColor: FudsColors.border,
    ...FudsShadow.sm,
  },
  mapFrame: { height: 270, width: '100%', backgroundColor: FudsColors.background },
  mapFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  mapFallbackText: { fontSize: 13, fontWeight: '700', color: FudsColors.foreground },
  mapStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    backgroundColor: FudsColors.card,
    borderTopWidth: 1,
    borderTopColor: FudsColors.border,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: FudsColors.border },
  statLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: FudsColors.mutedForeground },
  statValue: { fontSize: 15, fontWeight: '800', color: FudsColors.foreground },
  card: {
    padding: 16,
    borderRadius: FudsRadius.lg,
    backgroundColor: FudsColors.card,
    borderWidth: 1,
    borderColor: FudsColors.border,
    ...FudsShadow.sm,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: FudsColors.primary,
    marginBottom: 6,
  },
  statusHeadline: { fontSize: 17, fontWeight: '800', color: FudsColors.foreground },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: FudsColors.openBg,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: FudsColors.openText,
  },
  liveChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: FudsColors.openText,
  },
  statusDetail: { fontSize: 13, color: FudsColors.mutedForeground, marginTop: 3, lineHeight: 18 },
  stepsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, gap: 6 },
  stepCol: { flex: 1, alignItems: 'center', gap: 6 },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: FudsColors.background,
    borderWidth: 1,
    borderColor: FudsColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleDone: { backgroundColor: FudsColors.primary, borderColor: FudsColors.primary },
  stepLabel: { fontSize: 10, fontWeight: '600', color: FudsColors.mutedForeground, textAlign: 'center' },
  stepLabelDone: { color: FudsColors.foreground, fontWeight: '800' },
  routeLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  routeTitle: { fontSize: 14, fontWeight: '700', color: FudsColors.foreground },
  routeAddr: { fontSize: 12, color: FudsColors.mutedForeground, marginTop: 2 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: FudsColors.background,
  },
  itemName: { fontSize: 13, color: FudsColors.foreground, flex: 1, paddingRight: 8 },
  itemPrice: { fontSize: 13, fontWeight: '700', color: FudsColors.foreground },
  scheduleSlotBlock: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: FudsColors.border,
  },
  scheduleSlotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  scheduleMealPill: {
    backgroundColor: FudsColors.openBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  scheduleMealPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: FudsColors.openText,
    letterSpacing: 0.4,
  },
  scheduleSlotTime: {
    fontSize: 12,
    fontWeight: '700',
    color: FudsColors.mutedForeground,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingTop: 8 },
  totalLabel: { fontSize: 14, fontWeight: '800', color: FudsColors.foreground },
  totalValue: { fontSize: 16, fontWeight: '800', color: FudsColors.primary },
});
