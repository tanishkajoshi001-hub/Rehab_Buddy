import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { DoctorDataPort } from '../shared/contracts';
import {
  DemoDoctorDataPort,
  HybridDoctorDataPort,
  configureOfflineStorage,
  resetOfflineStoreForTests,
} from '../shared/adapters';
import { registerAppOfflineSeeds } from '../app/offline/registerAppOfflineSeeds';
import { DEMO_EXERCISES } from '../features/rehab-tracking/config/exercises';
import { DEMO_PATIENT_ID } from '../features/patient/demo/mockPatientDataPort';

function walkTypeScriptFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') {
        results.push(...walkTypeScriptFiles(full));
      }
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Architecture Boundaries, Contracts & Catalog Safety', () => {
  beforeEach(() => {
    configureOfflineStorage(undefined);
    resetOfflineStoreForTests();
    registerAppOfflineSeeds();
  });

  it('prevents any production module under src/shared/ from importing src/features/', () => {
    const sharedDir = path.resolve(process.cwd(), 'src', 'shared');
    const files = walkTypeScriptFiles(sharedDir);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `${path.relative(process.cwd(), file)} imports features`).not.toMatch(
        /from\s+['"][^'"]*features[^'"]*['"]/
      );
    }
  });

  it('keeps DoctorWorkspacePage coupled strictly to DoctorDataPort interface, not concrete adapters', () => {
    const doctorPagePath = path.resolve(
      process.cwd(),
      'src',
      'features',
      'doctor',
      'DoctorWorkspacePage.tsx'
    );
    const content = fs.readFileSync(doctorPagePath, 'utf8');
    expect(content).not.toMatch(/\bHybridDoctorDataPort\b/);
    expect(content).not.toMatch(/\bcreatePatientDataPort\b/);
    expect(content).toMatch(/\bDoctorDataPort\b/);
  });

  it('satisfies identical DoctorDataPort contract semantics across Demo and Hybrid offline implementations', async () => {
    const ports: DoctorDataPort[] = [new DemoDoctorDataPort(), new HybridDoctorDataPort()];

    for (const port of ports) {
      const roster = await port.listPatients('demo-doctor-001');
      expect(roster.length).toBeGreaterThanOrEqual(2);
      expect(roster.some((p) => p.patientId === DEMO_PATIENT_ID)).toBe(true);

      const sessions = await port.getPatientSessions(DEMO_PATIENT_ID);
      expect(Array.isArray(sessions)).toBe(true);
      expect(sessions.length).toBeGreaterThan(0);

      const plan = await port.getPatientPlan(DEMO_PATIENT_ID);
      expect(plan).not.toBeNull();
      expect(plan?.patientId).toBe(DEMO_PATIENT_ID);

      if (plan) {
        const res = await port.savePatientPlan({
          patientId: plan.patientId,
          doctorId: 'demo-doctor-001',
          plan: { ...plan, painStopThreshold: 6 },
          updatedAt: '2026-12-01T12:00:00.000Z',
        });
        expect(res).toMatchObject({ outcome: 'saved_offline_demo', durableStorage: true });
        const reloaded = await port.getPatientPlan(DEMO_PATIENT_ID);
        expect(reloaded?.painStopThreshold).toBe(6);
      }
      resetOfflineStoreForTests();
    }
  });

  it('keeps the entire active exercise catalog scoped to Elbow & Forearm and marked demo_unvalidated', () => {
    const entries = Object.values(DEMO_EXERCISES);
    expect(entries).toHaveLength(3);
    for (const def of entries) {
      expect(def.clinicianReviewStatus).toBe('demo_unvalidated');
      expect(def.bodyRegion).toBe('upper_limb');
      expect(def.angle.proximal).toBe('LEFT_SHOULDER');
      expect(def.angle.vertex).toBe('LEFT_ELBOW');
      expect(def.angle.distal).toBe('LEFT_WRIST');
    }
  });
});
