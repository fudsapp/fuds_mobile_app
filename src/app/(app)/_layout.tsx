import { Redirect, Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBootSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/auth';
import { CartProvider } from '@/context/cart';
import { useFudsTheme } from '@/context/theme';

export default function AppLayout() {
  const { isSignedIn, isLoading } = useAuth();
  const { colors } = useFudsTheme();

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.loader, { backgroundColor: colors.background }]} edges={['top']}>
        <AppBootSkeleton />
      </SafeAreaView>
    );
  }

  if (!isSignedIn) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return <Redirect href={'/(auth)/login' as any} />;
  }

  return (
    <CartProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="marketplace" options={{ headerShown: false }} />
        <Stack.Screen name="category/[group]" options={{ headerShown: false }} />
        <Stack.Screen name="schedule/pick-meal" options={{ headerShown: false }} />
        <Stack.Screen name="vendor/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ headerShown: false }} />
        <Stack.Screen name="support" options={{ headerShown: false }} />
        <Stack.Screen name="password-security" options={{ headerShown: false }} />
        <Stack.Screen name="payment-settings" options={{ headerShown: false }} />
        <Stack.Screen name="payment/[orderId]" options={{ headerShown: false }} />
        <Stack.Screen name="order/[orderId]" options={{ headerShown: false }} />
        <Stack.Screen name="market-list" options={{ headerShown: false }} />
        <Stack.Screen name="privacy-permissions" options={{ headerShown: false }} />
      </Stack>
    </CartProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
  },
});
