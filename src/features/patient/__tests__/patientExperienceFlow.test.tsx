import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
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

  it('switches to Today plan tab and blocks Start when pain meets stop threshold', async () => {
    const dataPort = new MockPatientDataPort();
    await act(async () => {
      render(
        <AppProviders>
          <PatientExperiencePage dataPort={dataPort} />
        </AppProviders>
      );
    });

    await act(async () => {
      window.dispatchEvent(new CustomEvent('rehabbuddy:patient-tab', { detail: 'plan' }));
    });

    expect(screen.getByTestId('screen-p03-plan')).toBeInTheDocument();
    const startBtn = screen.getByTestId('patient-start-exercise-elbow_flexion_extension_rep');
    expect(startBtn).toBeEnabled();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '8' }));
    });

    expect(startBtn).toBeDisabled();
    expect(screen.getByText(/Pain Above Safety Threshold/i)).toBeInTheDocument();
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
