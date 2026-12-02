-- Document profiles.preferences.volumeLandmarks shape.
-- Thresholds stay in jsonb so athletes can customize per muscle without
-- a rigid column matrix. Defaults (MEV 8 / MAV 16 / MRV 22) live in
-- packages/db and are applied when the key is absent.
--
-- Example:
-- {
--   "volumeLandmarks": {
--     "defaults": { "mev": 8, "mav": 16, "mrv": 22 },
--     "byMuscle": { "chest": { "mrv": 28 } }
--   }
-- }

comment on column public.profiles.preferences is
  'JSON preferences. Known keys: onboarding, volumeLandmarks (MEV/MAV/MRV set thresholds per muscle).';
