-- 002: trucks, sites and drivers (all belong to a contractor)

CREATE TABLE trucks (
  truck_id            SERIAL PRIMARY KEY,
  contractor_id       INT NOT NULL REFERENCES contractors(contractor_id),
  registration_number VARCHAR(10) NOT NULL,
  truck_name          VARCHAR(50),
  make                VARCHAR(50),
  model               VARCHAR(50),
  year                SMALLINT,
  vehicle_type        VARCHAR(30) NOT NULL,
  truck_status        VARCHAR(20) NOT NULL DEFAULT 'active'
                      CHECK (truck_status IN ('active', 'in_service', 'inactive')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (contractor_id, registration_number)
);

CREATE TABLE sites (
  site_id       SERIAL PRIMARY KEY,
  contractor_id INT NOT NULL REFERENCES contractors(contractor_id),
  site_name     VARCHAR(150) NOT NULL,
  site_address  TEXT,
  status        VARCHAR(20) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'inactive')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE drivers (
  driver_id              SERIAL PRIMARY KEY,
  user_id                INT NOT NULL UNIQUE REFERENCES users(user_id),
  contractor_id          INT NOT NULL REFERENCES contractors(contractor_id),
  is_owner_driver        BOOLEAN NOT NULL DEFAULT false,
  driver_status          VARCHAR(20) NOT NULL DEFAULT 'active'
                         CHECK (driver_status IN ('active', 'inactive')),
  joining_date           DATE,
  regular_truck_id       INT REFERENCES trucks(truck_id),
  abn                    CHAR(11) CHECK (abn ~ '^[0-9]{11}$'),
  home_address           TEXT,
  emergency_name         VARCHAR(100),
  emergency_relationship VARCHAR(50),
  emergency_phone        VARCHAR(20),
  licence_number         VARCHAR(20),
  licence_state          VARCHAR(3),
  licence_class          VARCHAR(3),
  licence_expiry         DATE,
  own_company_name       VARCHAR(150),
  own_company_acn        CHAR(9) CHECK (own_company_acn ~ '^[0-9]{9}$'),
  own_company_abn        CHAR(11) CHECK (own_company_abn ~ '^[0-9]{11}$'),
  use_company_on_invoice BOOLEAN NOT NULL DEFAULT false,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_drivers_contractor ON drivers(contractor_id);
CREATE INDEX idx_trucks_contractor  ON trucks(contractor_id);
CREATE INDEX idx_sites_contractor   ON sites(contractor_id);