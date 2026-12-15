-- 008: run sheets (photos or PDFs, kept 30 days) and fuel records with receipts.
-- Files are stored inside the database (BYTEA). Fine for a small team; a bigger
-- app would move them to file storage such as S3 or Cloudflare R2.

CREATE TABLE run_sheets (
  run_sheet_id  SERIAL PRIMARY KEY,
  driver_id     INT NOT NULL REFERENCES drivers(driver_id) ON DELETE CASCADE,
  contractor_id INT NOT NULL REFERENCES contractors(contractor_id),
  work_date     DATE NOT NULL,
  file_name     VARCHAR(120) NOT NULL,
  mime_type     VARCHAR(40) NOT NULL,
  size_bytes    INT NOT NULL,
  data          BYTEA NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX run_sheets_driver_date ON run_sheets (driver_id, work_date);
CREATE INDEX run_sheets_created ON run_sheets (created_at);

-- A week the driver has sent to the contractor. Until then the contractor can't see it.
CREATE TABLE run_sheet_sends (
  driver_id  INT NOT NULL REFERENCES drivers(driver_id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (driver_id, week_start)
);

CREATE TABLE fuel_entries (
  fuel_id        SERIAL PRIMARY KEY,
  contractor_id  INT NOT NULL REFERENCES contractors(contractor_id),
  truck_id       INT NOT NULL REFERENCES trucks(truck_id),
  entered_by     INT NOT NULL REFERENCES users(user_id),
  fuel_date      DATE NOT NULL,
  amount         NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  litres         NUMERIC(8,2) CHECK (litres > 0),
  odometer       INT CHECK (odometer >= 0),
  receipt_name   VARCHAR(120),
  receipt_type   VARCHAR(40),
  receipt        BYTEA,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX fuel_truck_date ON fuel_entries (truck_id, fuel_date DESC);
