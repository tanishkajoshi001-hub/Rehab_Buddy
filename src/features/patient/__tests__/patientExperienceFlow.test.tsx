import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AppProviders } from '../../../app/providers/AppProviders';
import { PatientExperiencePage } from '../PatientExperiencePage';
import { MockPatientDataPort } from '../demo/mockPatientDataPort';

describe('Patient Experience Clean Dashboard, Today Plan & Progress', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/patient');
  });

  it('renders Home dashboard with doctor-recommended exercises in rows and Start buttons', async () => {
    const dataPort = new MockPatientDataPort();
    await act(async () => {
      render(
        <AppProviders>
          <PatientExperiencePage dataPort={dataPort} />
        </AppProviders>
      );
    });

    expect(screen.getByTestId('patient-launch-mediapipe-btn')).toBeInTheDocument();
    expect(await screen.findByTestId('patient-todays-plan-rows')).toBeInTheDocument();
    expect(
      screen.getByTestId('patient-start-exercise-elbow_flexion_extension_rep')
    ).toBeInTheDocument();
    expect(screen.queryByText(/STEP 1/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/STEP 5/i)).not.toBeInTheDocument();
  });

  it('displays Today plan exercise rows directly on the Home dashboard', async () => {
    const dataPort = new MockPatientDataPort();
    await act(async () => {
      render(
        <AppProviders>
          <PatientExperiencePage dataPort={dataPort} />
        </AppProviders>
      );
    });

    expect(screen.getByTestId('patient-todays-plan-rows')).toBeInTheDocument();
    const startBtn = screen.getByTestId('patient-start-exercise-elbow_flexion_extension_rep');
    expect(startBtn).toBeEnabled();
  });

  it('switches to Progress tab and renders weekly accuracy chart', async () => {
    const dataPort = new MockPatientDataPort();
    await act(async () => {
      render(
        <AppProviders>
          <PatientExperiencePage dataPort={dataPort} />
        </AppProviders>
      );
    });

    await act(async () => {
      window.dispatchEvent(new CustomEvent('rehabbuddy:patient-tab', { detail: 'progress' }));
    });

    expect(await screen.findByTestId('screen-p10-progress')).toBeInTheDocument();
    expect(screen.getByText(/Form accuracy this week/i)).toBeInTheDocument();
  });
});
