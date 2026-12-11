-- ============================================================================
-- GITA DEVI HOTEL HMS - PHASE 1 CHECK-IN / CHECK-OUT PARTIAL UNIQUE INDEXES
-- STATUS: REVIEWED MIGRATION ONLY (DO NOT EXECUTE WITHOUT APPROVAL)
--
-- Pre-flight duplicate checks (must both return 0 rows prior to applying):
--   SELECT reservation_id, COUNT(*) FROM check_in_out WHERE actual_check_out IS NULL GROUP BY reservation_id HAVING COUNT(*) > 1;
--   SELECT room_id, COUNT(*) FROM check_in_out WHERE actual_check_out IS NULL GROUP BY room_id HAVING COUNT(*) > 1;
-- ============================================================================

BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_check_in_out_active_reservation
  ON check_in_out (reservation_id)
  WHERE actual_check_out IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_check_in_out_active_room
  ON check_in_out (room_id)
  WHERE actual_check_out IS NULL;

CREATE INDEX IF NOT EXISTS idx_check_in_out_room_active_lookup
  ON check_in_out (room_id, actual_check_out);

COMMIT;
