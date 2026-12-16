import React from 'react';
import { WifiOff } from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { language } = useShopStore();
  const isAm = language === 'am';

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-300 bg-amber-50 px-3 py-2 text-amber-950 sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2 text-xs font-medium">
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span>
          {isAm
            ? 'ኢንተርኔት ተቋርጧል — የተቀመጡ መረጃዎች እየታዩ ነው። ሲመለስ በራሱ ይመሳሰላል።'
            : 'Offline mode — showing cached data. Changes sync automatically when reconnected.'}
        </span>
      </div>
    </div>
  );
};
