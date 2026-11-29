import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AppProviders } from '../../../app/providers/AppProviders';
import { PatientExperiencePage } from '../PatientExperiencePage';
import { MockPatientDataPort } from '../demo/mockPatientDataPort';
import { MockRehabTrackingController } from '../demo/mockRehabTrackingController';

function renderPatientPage(options?: {
  dataPort?: MockPatientDataPort;
  trackingController?: MockRehabTrackingController;
}) {
  return render(
    <AppProviders>
      <PatientExperiencePage
        dataPort={options?.dataPort}
        trackingController={options?.trackingController}
      />
    </AppProviders>
  );
}

async function advanceThroughConsent(options?: { shareData?: boolean; language?: 'en' | 'hi' }) {
  if (options?.language === 'hi') {
    await act(async () => {
      fireEvent.click(screen.getByTestId('language-choice-hi'));
    });
  }
  await act(async () => {
    fireEvent.click(screen.getByTestId('p01-language-continue'));
  });
  await act(async () => {
    fireEvent.click(screen.getByTestId('p01-welcome-continue'));
  });
  await act(async () => {
    fireEvent.click(screen.getByTestId('p02-camera-consent-checkbox'));
    fireEvent.click(
      screen.getByTestId(
        options?.shareData === false ? 'p02-data-consent-local' : 'p02-data-consent-share'
      )
    );
  });
  await act(async () => {
    fireEvent.click(screen.getByTestId('p02-continue'));
  });
}

describe('Patient Experience End-to-End Flows (Screens P01–P10)', () => {
  const originalLocalStorage = window.localStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key) => store.get(key) ?? null,
      key: (index) => Array.from(store.keys())[index] ?? null,
      removeItem: (key) => {
        store.delete(key);
      },
      setItem: (key, value) => {
        store.set(key, String(value));
      },
    };
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('completes full P01–P10 journey with saving enabled and displays progress', async () => {
    const dataPort = new MockPatientDataPort();
    const saveSpy = vi.spyOn(dataPort, 'saveSession');
    const controller = new MockRehabTrackingController();

    renderPatientPage({ dataPort, trackingController: controller });

    await advanceThroughConsent({ shareData: true });

    // P03: Two agreed demo elbow configs rendered with unvalidated badge
    expect(screen.getByTestId('screen-p03-plan')).toBeInTheDocument();
    expect(screen.getByTestId('exercise-card-elbow_flexion_extension_rep')).toBeInTheDocument();
    expect(screen.getByTestId('exercise-card-elbow_isometric_hold')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('select-exercise-elbow_flexion_extension_rep'));
    });

    // P04: Pre-session pain below threshold (3 < 7)
    await act(async () => {
      fireEvent.click(screen.getByTestId('pre-pain-value-3'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p04-submit-pain'));
    });

    // P05: Camera setup -> Ready -> Begin Exercise
    expect(screen.getByTestId('screen-p05-camera-setup')).toBeInTheDocument();
    expect(screen.getByTestId('p05-start-camera-setup')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-start-camera-setup'));
    });
    expect(screen.getByTestId('p05-begin-exercise')).toBeEnabled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-begin-exercise'));
    });

    // P06: Active exercise displays controller values & completes goal
    expect(screen.getByTestId('screen-p06-active-session')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('p06-demo-advance'));
    });
    expect(screen.getByTestId('p06-rep-counter')).toHaveTextContent('1 / 10');

    await act(async () => {
      fireEvent.click(screen.getByTestId('p06-demo-goal-complete'));
    });
    expect(screen.getByTestId('p07-goal-reached')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('p07-proceed-post-pain'));
    });

    // P08: Post-session pain check
    expect(screen.getByTestId('screen-p08-post-pain')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('post-pain-value-2'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p08-submit-pain'));
    });

    // P09: Summary confirms single save and navigates to P10 Progress
    expect(screen.getByTestId('screen-p09-summary')).toBeInTheDocument();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('p09-save-success')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('p09-view-progress'));
    });
    expect(screen.getByTestId('screen-p10-progress')).toBeInTheDocument();
    expect(screen.getByTestId('p10-total-sessions')).toHaveTextContent('3');
    expect(screen.getByText('Not available')).toBeInTheDocument();
  });

  it('blocks session start when pre-pain meets/exceeds configured painStopThreshold', async () => {
    const dataPort = new MockPatientDataPort({ painStopThreshold: 6 });
    renderPatientPage({ dataPort });

    await advanceThroughConsent({ shareData: true });
    await act(async () => {
      fireEvent.click(screen.getByTestId('select-exercise-elbow_flexion_extension_rep'));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('pre-pain-value-6'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p04-submit-pain'));
    });

    expect(screen.getByTestId('screen-p04-safety-blocked')).toBeInTheDocument();
    expect(screen.queryByTestId('screen-p05-camera-setup')).not.toBeInTheDocument();
  });

  it('recovers tracking loss in place, freezes totals on Stop, and skips saveSession when sharing declined', async () => {
    const dataPort = new MockPatientDataPort();
    const saveSpy = vi.spyOn(dataPort, 'saveSession');
    const controller = new MockRehabTrackingController();

    renderPatientPage({ dataPort, trackingController: controller });

    await advanceThroughConsent({ shareData: false });
    await act(async () => {
      fireEvent.click(screen.getByTestId('select-exercise-elbow_flexion_extension_rep'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('pre-pain-value-2'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p04-submit-pain'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-start-camera-setup'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-begin-exercise'));
    });

    // Advance 2 reps, lose person -> TRACKING_DEGRADED -> Resume disabled -> restore ready -> Resume in place
    await act(async () => {
      fireEvent.click(screen.getByTestId('p06-demo-advance'));
      fireEvent.click(screen.getByTestId('p06-demo-advance'));
    });
    expect(screen.getByTestId('p06-rep-counter')).toHaveTextContent('2 / 10');

    await act(async () => {
      fireEvent.click(screen.getByTestId('p06-demo-person-lost'));
    });
    expect(screen.getByTestId('p07-resume-button')).toBeDisabled();

    await act(async () => {
      fireEvent.click(screen.getByTestId('p06-demo-tracking-restored'));
    });
    expect(screen.getByTestId('p07-resume-button')).toBeEnabled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('p07-resume-button'));
    });
    expect(screen.getByTestId('p06-rep-counter')).toHaveTextContent('2 / 10');

    // Stop freezes totals; late emissions do not alter totals
    await act(async () => {
      fireEvent.click(screen.getByTestId('p07-stop-button'));
    });
    expect(screen.getByTestId('p07-stopped')).toBeInTheDocument();

    await act(async () => {
      controller.emitMockSnapshot({ repCount: 9 });
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('p07-proceed-post-pain'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('post-pain-value-8'));
    });
    // Rapid double click on submit must never call saveSession
    await act(async () => {
      const submitBtn = screen.getByTestId('p08-submit-pain');
      fireEvent.click(submitBtn);
      fireEvent.click(submitBtn);
    });

    expect(screen.getByTestId('screen-p09-summary')).toBeInTheDocument();
    expect(screen.getByTestId('p09-reps')).toHaveTextContent('2 / 10');
    expect(screen.getByTestId('p09-pain-alert')).toBeInTheDocument();
    expect(screen.getByTestId('p09-consent-declined')).toBeInTheDocument();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('prevents duplicate saveSession on rapid repeated submissions when sharing is enabled', async () => {
    const dataPort = new MockPatientDataPort();
    const saveSpy = vi.spyOn(dataPort, 'saveSession');
    const controller = new MockRehabTrackingController();

    renderPatientPage({ dataPort, trackingController: controller });

    await advanceThroughConsent({ shareData: true });
    await act(async () => {
      fireEvent.click(screen.getByTestId('select-exercise-elbow_flexion_extension_rep'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('pre-pain-value-1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p04-submit-pain'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-start-camera-setup'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-begin-exercise'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p07-stop-button'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p07-proceed-post-pain'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('post-pain-value-2'));
    });
    await act(async () => {
      const submitBtn = screen.getByTestId('p08-submit-pain');
      fireEvent.click(submitBtn);
      fireEvent.click(submitBtn);
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('honestly reports unavailable Hindi speech while keeping Hindi text visible', async () => {
    renderPatientPage();
    await advanceThroughConsent({ shareData: true, language: 'hi' });

    await act(async () => {
      fireEvent.click(screen.getByTestId('select-exercise-elbow_flexion_extension_rep'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('pre-pain-value-2'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p04-submit-pain'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-start-camera-setup'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-begin-exercise'));
    });

    expect(screen.getByTestId('p06-voice-unavailable')).toBeInTheDocument();
    expect(screen.getByTestId('p06-guidance')).toHaveTextContent('लक्ष्य');
  });
});
