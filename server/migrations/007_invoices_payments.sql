-- 007: invoices sent inside Drivora, and the payment updates on them

CREATE TABLE invoices (
  invoice_id        SERIAL PRIMARY KEY,
  driver_id         INT NOT NULL REFERENCES drivers(driver_id),
  contractor_id     INT NOT NULL REFERENCES contractors(contractor_id),
  invoice_number    VARCHAR(30) NOT NULL,
  week_start        DATE NOT NULL,              -- the Monday of the week invoiced
  total_minutes     INT NOT NULL,
  hourly_rate       NUMERIC(10, 2) NOT NULL,
  gst_rate          NUMERIC(5, 2) NOT NULL,
  rate_includes_gst BOOLEAN NOT NULL DEFAULT false,
  subtotal          NUMERIC(12, 2) NOT NULL,    -- before GST
  gst_amount        NUMERIC(12, 2) NOT NULL,
  total             NUMERIC(12, 2) NOT NULL,
  lines             JSONB NOT NULL,             -- a copy of each day, so later edits to hours don't change a sent invoice
  from_details      JSONB NOT NULL,             -- who it's from, as it was when sent
  to_details        JSONB NOT NULL,             -- who it's billed to, as it was when sent
  status            VARCHAR(20) NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'paid', 'delayed')),
  expected_date     DATE,                       -- when a delayed payment should arrive
  sent_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at           TIMESTAMPTZ,
  UNIQUE (driver_id, invoice_number),
  UNIQUE (driver_id, week_start)                -- one invoice per week
);
CREATE INDEX idx_invoices_contractor ON invoices(contractor_id, status);

CREATE TABLE payment_events (
  event_id      SERIAL PRIMARY KEY,
  invoice_id    INT NOT NULL REFERENCES invoices(invoice_id) ON DELETE CASCADE,
  kind          VARCHAR(20) NOT NULL CHECK (kind IN ('sent', 'paid', 'delayed')),
  expected_date DATE,
  created_by    INT REFERENCES users(user_id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_events_invoice ON payment_events(invoice_id);
