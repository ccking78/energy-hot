ALTER TABLE energy_price_sources ADD COLUMN raw_hash text;
CREATE TABLE energy_update_slots(
 slot timestamptz PRIMARY KEY,
 status text NOT NULL DEFAULT 'running' CHECK(status IN('running','ok','partial','superseded')),
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz
);
CREATE TABLE energy_update_tasks(
 slot timestamptz NOT NULL REFERENCES energy_update_slots(slot),
 target text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','running','ok','failed','superseded')),
 attempts integer NOT NULL DEFAULT 0,
 next_retry_at timestamptz,
 lease_until timestamptz,
 finished_at timestamptz,
 result jsonb,
 error text,
 PRIMARY KEY(slot,target)
);
CREATE INDEX energy_update_tasks_due ON energy_update_tasks(status,next_retry_at);
