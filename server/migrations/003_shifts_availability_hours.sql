-- 003: shifts, who is on them, driver availability, and hours worked

CREATE TABLE shifts (
  shift_id          SERIAL PRIMARY KEY,
  contractor_id     INT NOT NULL REFERENCES contractors(contractor_id),
  site_id           INT NOT NULL REFERENCES sites(site_id),
  shift_date        DATE NOT NULL,
  start_time        TIME NOT NULL,
  vehicle_type      VARCHAR(30),
  required_drivers  SMALLINT NOT NULL DEFAULT 1 CHECK (required_drivers > 0),
  shift_description TEXT,
  shift_status      VARCHAR(20) NOT NULL DEFAULT 'open'
                    CHECK (shift_status IN ('open', 'allocated', 'completed', 'cancelled')),
  series_id         UUID,  -- links shifts made together by "Plan a week"
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_shifts_contractor_date ON shifts(contractor_id, shift_date);

CREATE TABLE shift_assignments (
  shift_assignment_id SERIAL PRIMARY KEY,
  shift_id            INT NOT NULL REFERENCES shifts(shift_id) ON DELETE CASCADE,
  driver_id           INT NOT NULL REFERENCES drivers(driver_id),
  truck_id            INT REFERENCES trucks(truck_id),
  assigned_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  assignment_status   VARCHAR(20) NOT NULL DEFAULT 'active'
                      CHECK (assignment_status IN ('active', 'cancelled', 'reassigned')),
  UNIQUE (shift_id, driver_id)
);
CREATE INDEX idx_assignments_driver ON shift_assignments(driver_id);

CREATE TABLE driver_availability (
  availability_id     SERIAL PRIMARY KEY,
  driver_id           INT NOT NULL REFERENCES drivers(driver_id),
  available_date      DATE NOT NULL,
  availability_status VARCHAR(20) NOT NULL
                      CHECK (availability_status IN ('available', 'unavailable')),
  notes               TEXT,
  UNIQUE (driver_id, available_date)
);

CREATE TABLE time_entries (
  time_entry_id SERIAL PRIMARY KEY,
  driver_id     INT NOT NULL REFERENCES drivers(driver_id),
  shift_id      INT REFERENCES shifts(shift_id),
  work_date     DATE NOT NULL,
  start_time    TIME NOT NULL,
  end_time      TIME,          -- empty until the driver taps Finish
  is_edited     BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (driver_id, work_date)
);

-- Keeps the old times every time a driver edits a day (the "Edited" history)
CREATE TABLE time_entry_changes (
  change_id      SERIAL PRIMARY KEY,
  time_entry_id  INT NOT NULL REFERENCES time_entries(time_entry_id) ON DELETE CASCADE,
  old_start_time TIME,
  old_end_time   TIME,
  changed_by     INT NOT NULL REFERENCES users(user_id),
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);