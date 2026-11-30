/**
 * MaintenanceContext — polls the backend for platform access status.
 * When the superadmin pauses user access, every screen is replaced by
 * the MaintenanceScreen showing the custom message.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { BACKEND_URL, API_PREFIX } from '@/config/backend';

// ─── Types ────────────────────────────────────────────────────────────────────

interface MaintenanceState {
  /** true when the superadmin has paused platform access */
  isPaused: boolean;
  /** Admin's custom maintenance message */
  message: string;
  /** true while the first check is in-flight */
  isChecking: boolean;
  /** Manually trigger a re-check */
  recheck: () => void;
}

// How often (ms) to poll for maintenance status
const POLL_INTERVAL_MS = 30_000;

const DEFAULT_MESSAGE =
  'FUDS is temporarily unavailable for scheduled maintenance. Please check back shortly.';

// ─── Context ──────────────────────────────────────────────────────────────────

const MaintenanceContext = createContext<MaintenanceState>({
  isPaused: false,
  message: DEFAULT_MESSAGE,
  isChecking: true,
  recheck: () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function MaintenanceProvider({ children }: { children: React.ReactNode }) {
  const [isPaused, setIsPaused] = useState(false);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [isChecking, setIsChecking] = useState(true);
  const isMounted = useRef(true);

  const check = useCallback(async () => {
    try {
      const url = `${BACKEND_URL}${API_PREFIX}/status/maintenance`;
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) return; // backend down or error — don't flip to maintenance
      const data: { is_paused: boolean; message: string } = await res.json();
      if (!isMounted.current) return;
      setIsPaused(data.is_paused ?? false);
      setMessage(data.message ?? DEFAULT_MESSAGE);
    } catch {
      // Network error — assume platform is up (fail-open so users aren't locked out)
    } finally {
      if (isMounted.current) setIsChecking(false);
    }
  }, []);

  // Poll on mount and on interval
  useEffect(() => {
    isMounted.current = true;
    check();
    const timer = setInterval(check, POLL_INTERVAL_MS);
    return () => {
      isMounted.current = false;
      clearInterval(timer);
    };
  }, [check]);

  const value = useMemo<MaintenanceState>(
    () => ({ isPaused, message, isChecking, recheck: check }),
    [isPaused, message, isChecking, check]
  );

  return (
    <MaintenanceContext.Provider value={value}>
      {children}
    </MaintenanceContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useMaintenance(): MaintenanceState {
  return useContext(MaintenanceContext);
}
