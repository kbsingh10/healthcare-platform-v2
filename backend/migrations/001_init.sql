CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_users_email ON users (lower(email));

CREATE TABLE doctors (
  id               SERIAL PRIMARY KEY,
  name             TEXT NOT NULL,
  specialization   TEXT NOT NULL,
  experience       INTEGER NOT NULL CHECK (experience >= 0),
  consultation_fee NUMERIC(10,2) NOT NULL CHECK (consultation_fee >= 0),
  availability     TEXT NOT NULL DEFAULT 'Available' CHECK (availability IN ('Available', 'Unavailable')),
  available_days   TEXT[] NOT NULL DEFAULT '{Mon,Tue,Wed,Thu,Fri}',
  time_slots       TEXT[] NOT NULL DEFAULT '{09:00,10:00,11:00,14:00,15:00,16:00}'
);

-- A patient profile row exists for every patient user (admins have none).
CREATE TABLE patients (
  id      SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  email   TEXT NOT NULL,
  phone   TEXT NOT NULL
);

CREATE TABLE appointments (
  id               SERIAL PRIMARY KEY,
  patient_id       INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id        INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
  appointment_date DATE NOT NULL,
  appointment_time TEXT NOT NULL CHECK (appointment_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  reason           TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Confirmed', 'Cancelled', 'Completed')),
  reminder_sent    BOOLEAN NOT NULL DEFAULT FALSE,
  cancelled_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One active appointment per doctor/date/time. Cancelling frees the slot.
CREATE UNIQUE INDEX ux_active_slot
  ON appointments (doctor_id, appointment_date, appointment_time)
  WHERE status <> 'Cancelled';
CREATE INDEX ix_appointments_patient ON appointments (patient_id);
CREATE INDEX ix_appointments_date    ON appointments (appointment_date);
CREATE INDEX ix_appointments_status  ON appointments (status);
