/**
 * WaymorphicMapModal — interactive MapLibre GL JS map using Waymorphic Positron tiles
 * styled with FUDS brand colors for picking a delivery location.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';

import { FudsButton } from '@/components/ui/fuds-button';
import { FudsColors, FudsRadius, FudsShadow, Spacing } from '@/constants/theme';

const DEFAULT_LAGOS_COORDS = { latitude: 6.5244, longitude: 3.3792 };

type Coords = {
  latitude: number;
  longitude: number;
};

type WaymorphicMapModalProps = {
  visible: boolean;
  initialCoords?: Coords | null;
  onClose: () => void;
  onSelectLocation: (result: { address: string; coords: Coords }) => void;
};

function buildWaymorphicHtml(lat: number, lng: number): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.css" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; overflow: hidden; background: #F1EFE8; font-family: system-ui, -apple-system, sans-serif; }
    .fuds-pin {
      position: relative;
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: grab;
    }
    .fuds-pin-pulse {
      position: absolute;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: rgba(29, 158, 117, 0.25);
      border: 2px solid #9FE1CB;
    }
    .fuds-pin-core {
      position: relative;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #1D9E75;
      border: 3px solid #085041;
      box-shadow: 0 4px 12px rgba(8, 80, 65, 0.4);
    }
    .maplibregl-ctrl-group {
      border-radius: 12px !important;
      border: 1px solid #D8D4C8 !important;
      box-shadow: 0 4px 12px rgba(8, 80, 65, 0.12) !important;
      overflow: hidden;
    }
    .maplibregl-ctrl-group button {
      background-color: #FFFFFF !important;
      color: #085041 !important;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const startLat = ${lat};
    const startLng = ${lng};
    const map = new maplibregl.Map({
      container: 'map',
      style: 'https://tiles.waymorphic.com/styles/positron',
      center: [startLng, startLat],
      zoom: 14,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    const pinEl = document.createElement('div');
    pinEl.className = 'fuds-pin';
    pinEl.innerHTML = '<div class="fuds-pin-pulse"></div><div class="fuds-pin-core"></div>';

    const marker = new maplibregl.Marker({ element: pinEl, draggable: true })
      .setLngLat([startLng, startLat])
      .addTo(map);

    function emitCoords(lngLat) {
      const payload = JSON.stringify({
        type: 'fuds-map-select',
        latitude: lngLat.lat,
        longitude: lngLat.lng,
      });
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(payload);
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    }

    marker.on('dragend', () => {
      emitCoords(marker.getLngLat());
    });

    map.on('click', (e) => {
      marker.setLngLat(e.lngLat);
      map.easeTo({ center: e.lngLat, duration: 250 });
      emitCoords(e.lngLat);
    });

    window.addEventListener('message', (event) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data && data.type === 'fuds-map-center') {
          const next = [data.longitude, data.latitude];
          marker.setLngLat(next);
          map.flyTo({ center: next, zoom: 15, duration: 500 });
        }
      } catch (err) {}
    });
  </script>
</body>
</html>`;
}

async function reverseGeocodeCoords(coords: Coords): Promise<string> {
  if (Platform.OS !== 'web') {
    try {
      const results = await Location.reverseGeocodeAsync({
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      if (results.length > 0) {
        const place = results[0];
        const streetLine = [place.streetNumber, place.street].filter(Boolean).join(' ').trim();
        const parts = [
          streetLine || place.name || null,
          place.district || place.subregion || null,
          place.city || place.region || null,
        ].filter((p): p is string => Boolean(p && p.trim()));
        if (parts.length > 0) {
          return Array.from(new Set(parts.map((p) => p.trim()))).join(', ');
        }
      }
    } catch {
      // Fall through to coordinate string
    }
  } else {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}`,
      );
      if (res.ok) {
        const data = await res.json();
        const addr = data?.address;
        const street = [addr?.house_number, addr?.road].filter(Boolean).join(' ').trim();
        const parts = [
          street || data?.name || null,
          addr?.suburb || addr?.neighbourhood || addr?.city_district || null,
          addr?.city || addr?.town || addr?.state || null,
        ].filter((p): p is string => Boolean(p && String(p).trim()));
        if (parts.length > 0) {
          return Array.from(new Set(parts.map((p) => String(p).trim()))).join(', ');
        }
        if (typeof data?.display_name === 'string' && data.display_name.trim()) {
          return data.display_name.split(',').slice(0, 3).join(',').trim();
        }
      }
    } catch {
      // Fall through to coordinate string
    }
  }

  return `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
}

export function WaymorphicMapModal({
  visible,
  initialCoords,
  onClose,
  onSelectLocation,
}: WaymorphicMapModalProps) {
  const [coords, setCoords] = useState<Coords>(initialCoords ?? DEFAULT_LAGOS_COORDS);
  const [resolvedAddress, setResolvedAddress] = useState('Tap anywhere on the map to drop your pin');
  const [resolving, setResolving] = useState(false);
  const [locatingMe, setLocatingMe] = useState(false);
  const [iframeNode, setIframeNode] = useState<HTMLIFrameElement | null>(null);
  const [webViewKey, setWebViewKey] = useState(0);

  const NativeWebView = useMemo(() => {
    if (Platform.OS === 'web') return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('react-native-webview').WebView as React.ComponentType<any>;
    } catch {
      return null;
    }
  }, []);

  const updateSelectedCoords = useCallback(async (next: Coords) => {
    setCoords(next);
    setResolving(true);
    const label = await reverseGeocodeCoords(next);
    setResolvedAddress(label);
    setResolving(false);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const seed = initialCoords ?? DEFAULT_LAGOS_COORDS;
    void reverseGeocodeCoords(seed).then((label) => {
      if (!active) return;
      setCoords(seed);
      setResolvedAddress(label);
    });
    return () => {
      active = false;
    };
  }, [visible, initialCoords]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const onMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.type === 'fuds-map-select' && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          void updateSelectedCoords({ latitude: data.latitude, longitude: data.longitude });
        }
      } catch {
        // Ignore unrelated postMessage events
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [visible, updateSelectedCoords]);

  const handleRecenterToUser = async () => {
    setLocatingMe(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const next = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      await updateSelectedCoords(next);
      if (Platform.OS === 'web' && iframeNode?.contentWindow) {
        iframeNode.contentWindow.postMessage(
          JSON.stringify({ type: 'fuds-map-center', ...next }),
          '*',
        );
      } else {
        setWebViewKey((k) => k + 1);
      }
    } finally {
      setLocatingMe(false);
    }
  };

  const html = useMemo(() => buildWaymorphicHtml(coords.latitude, coords.longitude), [coords.latitude, coords.longitude]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.headerBtn} hitSlop={10}>
            <Ionicons name="arrow-back" size={20} color={FudsColors.foreground} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Choose on map</Text>
            <Text style={styles.headerSubtitle}>Tap or drag the pin to your gate</Text>
          </View>
          <TouchableOpacity
            onPress={handleRecenterToUser}
            disabled={locatingMe}
            style={styles.recenterBtn}
            activeOpacity={0.8}
          >
            {locatingMe ? (
              <ActivityIndicator size="small" color={FudsColors.primary} />
            ) : (
              <Ionicons name="locate" size={18} color={FudsColors.primary} />
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.mapWrap}>
          {Platform.OS === 'web' ? (
            React.createElement('iframe', {
              ref: setIframeNode,
              srcDoc: html,
              title: 'FUDS Delivery Map',
              style: { width: '100%', height: '100%', border: 'none' },
            })
          ) : NativeWebView ? (
            <NativeWebView
              key={webViewKey}
              originWhitelist={['*']}
              source={{ html }}
              style={styles.webview}
              javaScriptEnabled
              domStorageEnabled
              onMessage={(event: { nativeEvent: { data: string } }) => {
                try {
                  const data = JSON.parse(event.nativeEvent.data);
                  if (data?.type === 'fuds-map-select') {
                    void updateSelectedCoords({
                      latitude: data.latitude,
                      longitude: data.longitude,
                    });
                  }
                } catch {
                  // Ignore malformed messages
                }
              }}
            />
          ) : (
            <View style={styles.fallbackBox}>
              <Ionicons name="map-outline" size={36} color={FudsColors.primary} />
              <Text style={styles.fallbackTitle}>Map preview requires WebView</Text>
              <Text style={styles.fallbackText}>
                Install `react-native-webview` in the native app build to render the Waymorphic map on iOS and Android.
              </Text>
            </View>
          )}
        </View>

        <View style={styles.footerCard}>
          <View style={styles.addressPreview}>
            <View style={styles.pinBadge}>
              <Ionicons name="location" size={18} color={FudsColors.primaryForeground} />
            </View>
            <View style={styles.addressTextWrap}>
              <Text style={styles.addressLabel}>SELECTED PIN</Text>
              <Text style={styles.addressValue} numberOfLines={2}>
                {resolving ? 'Finding street name…' : resolvedAddress}
              </Text>
            </View>
          </View>

          <FudsButton
            label="Use this location"
            disabled={resolving}
            onPress={() => {
              onSelectLocation({ address: resolvedAddress, coords });
              onClose();
            }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: FudsColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: FudsColors.border,
    backgroundColor: FudsColors.background,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: FudsColors.card,
    borderWidth: 1,
    borderColor: FudsColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: FudsColors.foreground,
  },
  headerSubtitle: {
    fontSize: 11,
    color: FudsColors.mutedForeground,
    marginTop: 1,
  },
  recenterBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: FudsColors.openBg,
    borderWidth: 1,
    borderColor: FudsColors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapWrap: {
    flex: 1,
    backgroundColor: FudsColors.background,
  },
  webview: {
    flex: 1,
    backgroundColor: FudsColors.background,
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.two,
  },
  fallbackTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: FudsColors.foreground,
  },
  fallbackText: {
    fontSize: 13,
    color: FudsColors.mutedForeground,
    textAlign: 'center',
    lineHeight: 19,
  },
  footerCard: {
    padding: Spacing.three,
    gap: Spacing.two,
    backgroundColor: FudsColors.card,
    borderTopWidth: 1,
    borderTopColor: FudsColors.border,
    ...FudsShadow.md,
  },
  addressPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: FudsRadius.md,
    backgroundColor: FudsColors.background,
    borderWidth: 1,
    borderColor: FudsColors.border,
  },
  pinBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: FudsColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressTextWrap: {
    flex: 1,
    gap: 2,
  },
  addressLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: FudsColors.primary,
  },
  addressValue: {
    fontSize: 14,
    fontWeight: '700',
    color: FudsColors.foreground,
  },
});
