'use client';

import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store/store';
import { clearCredentials } from '@/store/authSlice';
import { setSearchKeyword } from '@/store/uiSlice';
import { useIngestTrends } from '@/services/trendApi';
import { useHasMounted } from '@/hooks/useHasMounted';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TrendingUp, Search, LogIn, UserPlus, LogOut, User, RefreshCw, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export const Navbar: React.FC = () => {
  const dispatch = useDispatch();
  const router = useRouter();
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const searchKeyword = useSelector((state: RootState) => state.ui.searchKeyword);
  const { mutate: triggerIngest, isPending: isSyncing } = useIngestTrends();
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState(searchKeyword);
  const hasMounted = useHasMounted();
  const isAdmin = Boolean(user?.roles?.includes('ROLE_ADMIN'));

  useEffect(() => {
    setLocalSearch(searchKeyword);
  }, [searchKeyword]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== searchKeyword) {
        dispatch(setSearchKeyword(localSearch));
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch, searchKeyword, dispatch]);

  const handleSyncTrends = () => {
    setSyncStatusMessage(null);
    triggerIngest(undefined, {
      onSuccess: (data) => {
        setSyncStatusMessage(`Synced ${data.totalIngested}`);
        setTimeout(() => setSyncStatusMessage(null), 4000);
      },
      onError: () => {
        setSyncStatusMessage('Sync failed');
        setTimeout(() => setSyncStatusMessage(null), 4000);
      },
    });
  };

  const handleLogout = () => {
    dispatch(clearCredentials());
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-50 h-14 border-b border-[#DFE8EF] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <TrendingUp className="h-5 w-5 text-[#1457D9]" />
          <span className="text-[16px] font-semibold tracking-tight text-[#10202E]">
            AI Trend Explorer
          </span>
        </Link>

        <div className="relative hidden max-w-[440px] flex-1 md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
          <Input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search repos, models, topics"
            className="h-9 pl-9"
          />
        </div>

        <div className="flex items-center gap-2.5">
          {hasMounted && isAuthenticated && isAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncTrends}
              disabled={isSyncing}
              title="Fetch latest AI repositories & models"
            >
              {isSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#1457D9]" />
              ) : syncStatusMessage ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#1457D9]" />
              )}
              <span className="hidden sm:inline">
                {isSyncing ? 'Syncing…' : syncStatusMessage || 'Sync Live Trends'}
              </span>
            </Button>
          )}

          {hasMounted && (isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-lg border border-[#DFE8EF] bg-[#EAF4FC]/60 px-2.5 py-1 sm:flex">
                <User className="h-3.5 w-3.5 text-[#1457D9]" />
                <span className="text-xs font-medium text-[#10202E]">
                  {user.firstName} {user.lastName}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button variant="outline" size="sm">
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign in</span>
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Sign up</span>
                </Button>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
};
