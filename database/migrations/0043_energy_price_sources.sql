CREATE TABLE energy_price_sources (
 source_id text PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
 checked_at timestamptz NOT NULL,
 last_ok_at timestamptz,
 status text NOT NULL CHECK(status IN ('ok','failed')),
 error text,
 parser_version text,
 content_hash text,
 article_id text REFERENCES articles(id) ON DELETE SET NULL,
 date_note text
);
