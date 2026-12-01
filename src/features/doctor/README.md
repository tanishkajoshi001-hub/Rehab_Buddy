# Doctor Workspace & Backend Integration (`src/features/doctor/`)

**Owner**: Person 2 (`feature/backend-doctor-release`)  
**Route**: `/doctor` (`DoctorWorkspacePage`)

## Capabilities Implemented
- **Patient Roster**: Lists assigned patients via `DoctorDataPort.listPatients()`, displaying last session timestamp, adherence percentage, latest pain score, and high-pain safety alert badges.
- **Session & Pain Telemetry**: Inspects patient session history (`getPatientSessions`), showing reps/hold progress, `Not available` for missing accuracy, pain deltas, and stop reasons.
- **Exercise Plan & ROM Editor**: Edits patient `painStopThreshold` (`0–10`), adjusts `targetRangeDeg` / `toleranceDeg` / `repGoal` / `holdSeconds`, assigns or removes Elbow & Forearm catalog exercises (including `elbow_gentle_flexion_rep`), preserves `demo_unvalidated` until explicit clinician review toggle, validates with `validateExerciseDefinition()`, and persists via `DoctorDataPort.savePatientPlan()`.
- **Supabase & Offline Mode**: Consumes canonical `DoctorDataPort` (`src/shared/contracts/doctor.ts`) backed by `HybridDoctorDataPort` (`src/shared/adapters/`) with `SupabaseClient` + Auth when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are configured, using strict demo isolation and local `localOfflineStore` (`localStorage` + coalesced sync queue) in offline/demo environments.
