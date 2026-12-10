'use client';

import { useEffect } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { syncShiftNotifications } from '@/lib/native/notifications';

export function useStoreAutomation() {
  const hasHydrated = useAppStore(
    (state) => state.hasHydrated,
  );

  const alertsEnabled = useAppStore(
    (state) => state.storeSettings.alertsEnabled,
  );

  const schedule = useAppStore(
    (state) => state.storeSettings.schedule,
  );

  const pauses = useAppStore(
    (state) => state.storeSettings.pauses,
  );

  const holidaysOverrides = useAppStore(
    (state) => state.storeSettings.holidaysOverrides,
  );

  const notificationPreferences = useAppStore(
    (state) => state.storeSettings.notificationPreferences,
  );

  const purchasePlanningTime = useAppStore(
    (state) => state.storeSettings.purchasePlanningTime,
  );

  const stockReviewTime = useAppStore(
    (state) => state.storeSettings.stockReviewTime,
  );

  useEffect(() => {
    if (!hasHydrated) return;

    void syncShiftNotifications({
      alertsEnabled,
      schedule,
      pauses,
      holidaysOverrides,
      notificationPreferences,
      purchasePlanningTime,
      stockReviewTime,
    });
  }, [
    alertsEnabled,
    hasHydrated,
    holidaysOverrides,
    notificationPreferences,
    pauses,
    purchasePlanningTime,
    schedule,
    stockReviewTime,
  ]);

  // A programação mantém os lembretes nativos; nunca abre ou encerra o expediente real.

  return null;
}
