import React, { Suspense, lazy } from 'react';
import { APP_ROUTES } from '../../shared/contracts';
import { useAppShell } from '../providers/useAppShell';
import { LandingPage } from '../slots/LandingPage';
import { AuthPage } from '../slots/AuthPage';
import { TrackingSlot } from '../slots/TrackingSlot';
import { PatientExperiencePage } from '../../features/patient';
import { NotFoundPage } from '../boundaries/NotFoundPage';
import { LoadingFallback } from '../boundaries/LoadingFallback';

const DoctorWorkspacePage = lazy(() =>
  import('../../features/doctor').then((m) => ({ default: m.DoctorWorkspacePage }))
);

export const AppRouter: React.FC = () => {
  const { currentPath, navigate } = useAppShell();
  const pathname = currentPath.split('?')[0] || '/';

  if (pathname === APP_ROUTES.HOME) {
    return <LandingPage />;
  }

  if (pathname === APP_ROUTES.AUTH) {
    return <AuthPage />;
  }

  if (
    pathname.startsWith(APP_ROUTES.TRACKING) ||
    pathname === APP_ROUTES.WORKBENCH
  ) {
    return <TrackingSlot />;
  }

  if (
    pathname === APP_ROUTES.PATIENT ||
    pathname.startsWith(`${APP_ROUTES.PATIENT}/`)
  ) {
    return <PatientExperiencePage />;
  }

  if (
    pathname === APP_ROUTES.DOCTOR ||
    pathname.startsWith(`${APP_ROUTES.DOCTOR}/`)
  ) {
    return (
      <Suspense fallback={<LoadingFallback />}>
        <DoctorWorkspacePage />
      </Suspense>
    );
  }

  return (
    <NotFoundPage
      path={currentPath}
      onNavigateHome={() => navigate(APP_ROUTES.HOME)}
    />
  );
};
