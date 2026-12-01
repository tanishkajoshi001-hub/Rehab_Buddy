import React, { Suspense, lazy } from 'react';
import { APP_ROUTES } from '../../shared/contracts';
import { useAppShell } from '../providers/useAppShell';
import { TrackingSlot } from '../slots/TrackingSlot';
import { PatientExperiencePage } from '../../features/patient';
import { NotFoundPage } from '../boundaries/NotFoundPage';
import { LoadingFallback } from '../boundaries/LoadingFallback';

const DoctorWorkspacePage = lazy(() =>
  import('../../features/doctor').then((m) => ({ default: m.DoctorWorkspacePage }))
);

export const AppRouter: React.FC = () => {
  const { currentPath, navigate } = useAppShell();

  if (
    currentPath === APP_ROUTES.HOME ||
    currentPath.startsWith(APP_ROUTES.TRACKING) ||
    currentPath === APP_ROUTES.WORKBENCH
  ) {
    return <TrackingSlot />;
  }

  if (
    currentPath === APP_ROUTES.PATIENT ||
    currentPath.startsWith(`${APP_ROUTES.PATIENT}/`)
  ) {
    return <PatientExperiencePage />;
  }

  if (
    currentPath === APP_ROUTES.DOCTOR ||
    currentPath.startsWith(`${APP_ROUTES.DOCTOR}/`)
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
