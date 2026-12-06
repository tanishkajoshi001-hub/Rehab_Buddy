import React, { useEffect, useState } from 'react';
import { Header } from '../../components/layout/Header';
import { APP_ROUTES } from '../../shared/contracts';
import { useAppShell } from '../providers/useAppShell';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language, setLanguage, t, currentPath, navigate, authSession, logout } = useAppShell();
  const [patientTab, setPatientTab] = useState<'home' | 'plan' | 'progress' | 'dashboard'>('home');

  useEffect(() => {
    const onTabSync = (evt: Event) => {
      const detail = (evt as CustomEvent<'home' | 'plan' | 'progress' | 'dashboard'>).detail;
      if (detail === 'home' || detail === 'plan' || detail === 'progress' || detail === 'dashboard') {
        setPatientTab(detail);
      }
    };
    window.addEventListener('rehabbuddy:patient-tab-sync', onTabSync);
    return () => window.removeEventListener('rehabbuddy:patient-tab-sync', onTabSync);
  }, []);

  const isLandingPage = currentPath === APP_ROUTES.HOME;
  const isDoctorRoute = currentPath.startsWith(APP_ROUTES.DOCTOR);

  const handlePatientTabChange = (tab: 'home' | 'plan' | 'progress' | 'dashboard') => {
    setPatientTab(tab);
    window.dispatchEvent(new CustomEvent('rehabbuddy:patient-tab', { detail: tab }));
  };

  if (isDoctorRoute) {
    return (
      <div className="min-h-screen bg-[#F7F9F8] text-[#111C16] flex flex-col font-sans">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F9F8] text-[#111C16] flex flex-col font-sans">
      <Header
        language={language}
        onLanguageChange={setLanguage}
        t={t}
        onLogoClick={() => navigate(APP_ROUTES.HOME)}
        authSession={authSession}
        onSignOut={() => {
          logout();
          navigate(APP_ROUTES.AUTH);
        }}
        currentPath={currentPath}
        onNavigate={navigate}
        patientTab={patientTab}
        onPatientTabChange={handlePatientTabChange}
      />

      <main
        className={
          isLandingPage
            ? 'flex-1 w-full flex flex-col'
            : 'flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col'
        }
      >
        {children}
      </main>
    </div>
  );
};
