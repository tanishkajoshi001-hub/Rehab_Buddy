import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { App } from '../app/App';

// Mock MediaPipe PoseService
vi.mock('../features/pose/services/poseService', () => ({
  poseService: {
    initialize: vi.fn().mockResolvedValue({}),
    getActiveDelegate: vi.fn().mockReturnValue('GPU'),
    recordCameraFrame: vi.fn(),
    detectVideoFrame: vi.fn().mockReturnValue({
      landmarks: null,
      isNewFrame: true,
      inferenceTimeMs: 12,
      avgInferenceTimeMs: 12,
      p95InferenceTimeMs: 15,
      inferenceFps: 30,
      cameraFps: 30,
      activeDelegate: 'GPU',
    }),
    evaluateKeyJoints: vi.fn().mockReturnValue({ trackingStatus: 'idle', keyJoints: {} }),
    close: vi.fn(),
  },
}));

describe('App Initial Render and Accessibility', () => {
  it('renders the clean landing page at / without workspace nav or auth form, and bilingual toggle works', async () => {
    window.history.pushState({}, '', '/');
    await act(async () => {
      render(<App />);
    });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Rehab/);
    expect(screen.getByText(/RECOVER FROM/i)).toBeInTheDocument();
    expect(screen.getByTestId('landing-get-started-btn')).toHaveTextContent(/Let's Get Started/i);
    expect(screen.queryByRole('navigation', { name: /Application route slots/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('auth-role-patient')).not.toBeInTheDocument();

    const hindiBtn = screen.getByRole('button', { name: /हिंदी में बदलें/i });
    await act(async () => {
      fireEvent.click(hindiBtn);
    });
    expect(screen.getByTestId('landing-get-started-btn')).toHaveTextContent(/शुरू करें/i);

    const englishBtn = screen.getByRole('button', { name: /Switch to English/i });
    await act(async () => {
      fireEvent.click(englishBtn);
    });
    expect(screen.getByTestId('landing-get-started-btn')).toHaveTextContent(/Let's Get Started/i);
  });

  it('navigates from Home -> Auth (role selection) -> Patient MediaPipe page and Doctor Add Patient / Reports', async () => {
    window.history.pushState({}, '', '/');
    await act(async () => {
      render(<App />);
    });

    // Click Let's Get Started -> Authentication page
    await act(async () => {
      fireEvent.click(screen.getByTestId('landing-get-started-btn'));
    });
    expect(screen.getByText(/Choose Your Role & Sign In/i)).toBeInTheDocument();
    expect(screen.getByTestId('auth-role-patient')).toBeInTheDocument();
    expect(screen.getByTestId('auth-role-doctor')).toBeInTheDocument();

    // Continue as Demo Patient -> Patient page with MediaPipe pipeline button
    await act(async () => {
      fireEvent.click(screen.getByTestId('auth-demo-patient'));
    });
    expect(
      await screen.findByTestId('patient-launch-mediapipe-btn', {}, { timeout: 5000 })
    ).toBeInTheDocument();

    // Sign out -> back to Auth and continue as Demo Doctor -> Doctor page with Add New Patient & Existing Patient Report
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('auth-demo-doctor'));
    });
    expect(
      await screen.findByTestId('doctor-workspace', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getAllByText('Patients')[0]);
    });
    expect(await screen.findByTestId('doctor-add-patient-toggle')).toBeInTheDocument();

    // Add a new patient on Doctor page
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-add-patient-toggle'));
    });
    const nameInput = screen.getByLabelText(/Patient Full Name/i);
    fireEvent.change(nameInput, { target: { value: 'Rohan Verma' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-add-patient-submit'));
    });
    expect(await screen.findByText(/Existing Patient Report — Rohan Verma/i)).toBeInTheDocument();
  }, 15000);

  it('renders application brand, clinical scope, and setup checklist on /tracking', async () => {
    window.history.pushState({}, '', '/tracking');
    await act(async () => {
      render(<App />);
    });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Rehab/);
    expect(screen.getByText(/Elbow & Forearm Rehabilitation/i)).toBeInTheDocument();
    expect(screen.getByText(/Setup Checklist for Best Results/i)).toBeInTheDocument();
    expect(screen.getAllByText(/100% On-Device Processing/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Start Camera/i })).toBeInTheDocument();
  });

  it('switches language from English to Hindi and updates UI text on /tracking', async () => {
    window.history.pushState({}, '', '/tracking');
    await act(async () => {
      render(<App />);
    });

    const hindiBtn = screen.getByRole('button', { name: /हिंदी में बदलें/i });
    await act(async () => {
      fireEvent.click(hindiBtn);
    });

    expect(screen.getByText(/कोहनी एवं अग्रभाग/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /कैमरा शुरू करें/i })).toBeInTheDocument();
    expect(screen.getByText(/उत्तम परिणाम के लिए सेटअप गाइड/i)).toBeInTheDocument();

    const englishBtn = screen.getByRole('button', { name: /Switch to English/i });
    await act(async () => {
      fireEvent.click(englishBtn);
    });
    expect(screen.getByText(/Elbow & Forearm Rehabilitation/i)).toBeInTheDocument();
  });
});
