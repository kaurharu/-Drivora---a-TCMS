-- 004: profile photos for everyone, and inductions for drivers

-- A small photo (resized in the browser to 256 x 256 before upload), stored as text
ALTER TABLE users ADD COLUMN photo TEXT;

CREATE TABLE driver_inductions (
  induction_id   SERIAL PRIMARY KEY,
  driver_id      INT NOT NULL REFERENCES drivers(driver_id) ON DELETE CASCADE,
  induction_name VARCHAR(150) NOT NULL,   -- e.g. "Brisbane DC site induction"
  completed_on   DATE,
  expires_on     DATE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_inductions_driver ON driver_inductions(driver_id);
