/**
 * Root layout — Wraps the entire app with AuthProvider.
 * Expo Router picks up the route groups automatically:
 *   /(auth)/* — unauthenticated screens
 *   /(app)/*  — protected screens (guarded by (app)/_layout.tsx)
 *
 * MaintenanceProvider polls /api/v1/status/maintenance every 30 s.
 * When the superadmin pauses platform access, MaintenanceScreen replaces
 * all children until access is restored.
 */

import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { AuthProvider } from '@/context/auth';
import { ThemeProvider } from '@/context/theme';
import { MaintenanceProvider, useMaintenance } from '@/context/maintenance';
import { MaintenanceScreen } from '@/components/MaintenanceScreen';
import { Slot } from 'expo-router';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Inner gate — reads MaintenanceContext (must be inside MaintenanceProvider) */
function AppGate() {
  const { isPaused, isChecking } = useMaintenance();

  // While the very first check is in-flight, render the app normally
  // (avoids a flash of MaintenanceScreen on cold start).
  if (!isChecking && isPaused) {
    return <MaintenanceScreen />;
  }

  return <Slot />;
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <KeyboardProvider>
      <ThemeProvider>
        <MaintenanceProvider>
          <AuthProvider>
            <AppGate />
          </AuthProvider>
        </MaintenanceProvider>
      </ThemeProvider>
    </KeyboardProvider>
  );
}