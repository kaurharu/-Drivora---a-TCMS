-- 005: truck rego/service dates and notes, and "new shift" notifications for drivers

ALTER TABLE trucks ADD COLUMN rego_expiry DATE;
ALTER TABLE trucks ADD COLUMN service_due DATE;
ALTER TABLE trucks ADD COLUMN truck_notes TEXT;   -- shown to the driver as "About truck"

-- When the driver last looked at My shifts. Allocations after this time count as "new".
ALTER TABLE drivers ADD COLUMN shifts_seen_at TIMESTAMPTZ NOT NULL DEFAULT now();
