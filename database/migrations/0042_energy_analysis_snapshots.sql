-- Bind energy facts to the exact analysis used by a publication, including reanalysis of unchanged material.
CREATE TABLE energy_analysis_data (
 analysis_id bigint PRIMARY KEY REFERENCES analyses(id) ON DELETE CASCADE,
 article_id text NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
 input_revision integer NOT NULL,
 data jsonb NOT NULL,
 disposition text NOT NULL CHECK (disposition IN ('ready','reference','candidate')),
 model text, reviewed_model text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX energy_analysis_article_idx ON energy_analysis_data(article_id, input_revision);

-- Older versions only retained one energy snapshot. Preserve the currently published matching revision.
INSERT INTO energy_analysis_data(analysis_id,article_id,input_revision,data,disposition,model,reviewed_model)
SELECT p.analysis_id,e.article_id,e.input_revision,e.data,
 CASE
  WHEN e.data->>'reviewRequested'='true' OR e.data->>'reviewStatus' IN ('pending','unavailable') THEN 'candidate'
  WHEN p.category='prices' AND (
   e.data->'price' IS NULL OR e.data->'price'='null'::jsonb OR
   e.data->'price'->'amount'->>'value' IS NULL OR e.data->'price'->'unit'->>'value' IS NULL OR e.data->'price'->'kind'->>'value' IS NULL OR
   coalesce(e.data->'price'->'subject'->>'value',e.data->'price'->'specification'->>'value',e.data->'projectName'->>'value',e.data->'scope'->>'value') IS NULL
  ) THEN 'candidate'
  WHEN e.data->'price' IS NOT NULL AND e.data->'price'<>'null'::jsonb AND e.data->>'comparable' IS DISTINCT FROM 'true' THEN 'reference'
  ELSE 'ready'
 END,e.model,e.reviewed_model
FROM energy_item_data e JOIN publications p ON p.article_id=e.article_id
JOIN analyses a ON a.id=p.analysis_id AND a.input_revision=e.input_revision
ON CONFLICT (analysis_id) DO NOTHING;
