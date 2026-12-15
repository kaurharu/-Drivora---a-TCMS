-- 006: leave requests. Drivers apply, their contractor approves or declines.
CREATE TABLE leave_requests (
  leave_id      SERIAL PRIMARY KEY,
  driver_id     INT NOT NULL REFERENCES drivers(driver_id) ON DELETE CASCADE,
  contractor_id INT NOT NULL REFERENCES contractors(contractor_id),
  leave_type    VARCHAR(20) NOT NULL CHECK (leave_type IN ('annual', 'personal')),
  from_date     DATE NOT NULL,
  to_date       DATE NOT NULL,
  reason        VARCHAR(300),
  status        VARCHAR(20) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  decision_note VARCHAR(300),            -- e.g. why it was declined
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at    TIMESTAMPTZ,
  CHECK (to_date >= from_date)
);
CREATE INDEX idx_leave_contractor ON leave_requests(contractor_id, status);
CREATE INDEX idx_leave_driver ON leave_requests(driver_id);

-- Days off that came from approved leave, so cancelling the leave can give the days back
ALTER TABLE driver_availability ADD COLUMN leave_id INT REFERENCES leave_requests(leave_id) ON DELETE SET NULL;
