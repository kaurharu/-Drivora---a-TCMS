-- 001: users (everyone who logs in) and contractors (company details)

CREATE TYPE user_role AS ENUM ('admin', 'contractor', 'driver');

CREATE TABLE users (
  user_id              SERIAL PRIMARY KEY,
  full_name            VARCHAR(100) NOT NULL,
  email                VARCHAR(255) NOT NULL UNIQUE,
  phone                VARCHAR(20),
  password_hash        TEXT NOT NULL,
  role                 user_role NOT NULL,
  account_status       VARCHAR(20) NOT NULL DEFAULT 'active'
                       CHECK (account_status IN ('active', 'inactive')),
  must_change_password BOOLEAN NOT NULL DEFAULT true,
  last_login           TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contractors (
  contractor_id    SERIAL PRIMARY KEY,
  user_id          INT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE RESTRICT,
  company_name     VARCHAR(150) NOT NULL,
  trading_name     VARCHAR(150),
  abn              CHAR(11) NOT NULL UNIQUE CHECK (abn ~ '^[0-9]{11}$'),
  acn              CHAR(9) CHECK (acn ~ '^[0-9]{9}$'),
  gst_registered   BOOLEAN NOT NULL DEFAULT false,
  business_address TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);