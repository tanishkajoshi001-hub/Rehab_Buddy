import React, { useState, useEffect, useCallback, Suspense } from 'react';
import type { AuthSession, SupportedLanguage } from '../../shared/contracts';
import {
  getStoredAuthSession,
  signOutBackend,
} from '../../shared/adapters';
import { en } from '../../locales/en';
import { hi } from '../../locales/hi';
import { publicAppConfig } from '../config/env';
import { ErrorBoundary } from '../boundaries/ErrorBoundary';
import { LoadingFallback } from '../boundaries/LoadingFallback';
import { AppShellContext } from './useAppShell';
import { registerAppOfflineSeeds } from '../offline/registerAppOfflineSeeds';

registerAppOfflineSeeds();

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<SupportedLanguage>(publicAppConfig.defaultLanguage);
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    getStoredAuthSession()
  );

  const logout = useCallback(() => {
    signOutBackend();
    setAuthSession(null);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to: string) => {
    if (typeof window !== 'undefined') {
      const nextPathname = to.split('?')[0] || '/';
      if (window.location.pathname + window.location.search !== to) {
        window.history.pushState({}, '', to);
      }
      setCurrentPath(nextPathname);
    }
  }, []);

  const t = language === 'en' ? en : hi;

  return (
    <ErrorBoundary>
      <AppShellContext.Provider
        value={{
          language,
          setLanguage,
          t,
          currentPath,
          navigate,
          authSession,
          setAuthSession,
          logout,
        }}
      >
        <Suspense fallback={<LoadingFallback />}>{children}</Suspense>
      </AppShellContext.Provider>
    </ErrorBoundary>
  );
};
