// Public scope at read time . Every query that decides whether a report is public now,
// listed, selected, or evidence of its fact uses these predicates over `publications p` (and, for
// evidence, `fact_articles fa`); no other module spells visibility, the release gate or the composite
// rule in SQL. What a publication holds is derived once, at publish time, by publish.ts and rules.ts.
import { sql } from "../db.ts";

/**
 * The release gate : a selected report appears once grouping settled or 180 s passed,
 * `visible_after`, judged at read time so no worker has to open it.
 */
export function releasedCondition(now: Date) {
  return sql`(NOT p.selected OR p.visible_after <= ${now})`;
}

/** Exact-analysis snapshots take precedence over the legacy latest-material record. */
export function energyAcceptedCondition() {
  return sql`(p.category IS DISTINCT FROM 'prices' OR
    EXISTS (SELECT 1 FROM energy_analysis_data snapshot WHERE snapshot.analysis_id=p.analysis_id) OR
    EXISTS (SELECT 1 FROM energy_item_data legacy JOIN analyses energy_an ON energy_an.id=p.analysis_id
      WHERE legacy.article_id=p.article_id AND legacy.input_revision=energy_an.input_revision)
  ) AND NOT EXISTS (
    SELECT 1 FROM energy_analysis_data ed WHERE ed.analysis_id=p.analysis_id AND ed.disposition='candidate'
  ) AND NOT EXISTS (
    SELECT 1 FROM energy_item_data legacy JOIN analyses energy_an ON energy_an.id=p.analysis_id
    WHERE legacy.article_id=p.article_id AND legacy.input_revision=energy_an.input_revision
      AND NOT EXISTS (SELECT 1 FROM energy_analysis_data snapshot WHERE snapshot.analysis_id=p.analysis_id)
      AND (legacy.data->>'reviewRequested'='true' OR legacy.data->>'reviewStatus' IN ('pending','unavailable')
        OR (p.category='prices' AND (
          legacy.data->'price' IS NULL OR legacy.data->'price'='null'::jsonb OR
          legacy.data->'price'->'amount'->>'value' IS NULL OR legacy.data->'price'->'unit'->>'value' IS NULL OR
          legacy.data->'price'->'kind'->>'value' IS NULL OR
          coalesce(legacy.data->'price'->'subject'->>'value',legacy.data->'price'->'specification'->>'value',legacy.data->'projectName'->>'value',legacy.data->'scope'->>'value') IS NULL
        )))
  )`;
}

/** Generated prose cannot safely be separated from its citations at read time. */
export function reportEnergyAcceptedCondition() {
  return sql`NOT EXISTS (
    SELECT 1 FROM jsonb_path_query(r.content, '$.**.itemId'::jsonpath) AS cited(id)
      JOIN publications p ON p.article_id = cited.id #>> '{}'
    WHERE NOT (${energyAcceptedCondition()})
  )`;
}

/** Candidates have the same withdrawal and release protection, but a separate read surface. */
export function candidateListedCondition(now:Date) {
  return sql`p.visibility='public' AND p.eligible AND ${releasedCondition(now)} AND NOT (${energyAcceptedCondition()})`;
}

/** Listed on public surfaces now: public, pool eligible, and past the release gate. */
export function listedCondition(now: Date) {
  return sql`p.visibility = 'public' AND p.eligible AND ${releasedCondition(now)} AND ${energyAcceptedCondition()}`;
}

/** Story reports include older editorial material outside the pool, but never withdrawn or gated content. */
export function storyReportCondition(now: Date) {
  return sql`p.visibility = 'public' AND s.participation_mode = 'editorial' AND ${releasedCondition(now)} AND ${energyAcceptedCondition()}`;
}

/** Selected reports still behind the release gate: caches of their scope must expire when it opens. */
export function pendingReleaseCondition(now: Date) {
  return sql`p.visibility = 'public' AND p.selected AND p.visible_after > ${now} AND ${energyAcceptedCondition()}`;
}

/** Selected set as the website shows it (home timeline, reading groups, topics): every selected report. */
export function selectedCondition(now: Date) {
  return sql`p.visibility = 'public' AND p.selected AND p.visible_after <= ${now} AND ${energyAcceptedCondition()}`;
}


/** The report was published from a composite (multi-topic) analysis: it only mentions facts . */
export function compositeCondition() {
  return sql`EXISTS (SELECT 1 FROM analyses evidence_an WHERE evidence_an.id = p.analysis_id AND evidence_an.output->>'scope' = 'composite')`;
}

/** `fa` links report `p` to a fact as evidence: a primary or report membership, never a composite. */
export function evidenceCondition() {
  return sql`fa.role <> 'mention' AND NOT ${compositeCondition()}`;
}

/**
 * Report `p` is still evidence of its own fact (`publications.fact_id`, written at publish time): a
 * membership removed or turned into a mention since then no longer counts.
 */
export function ownFactEvidenceCondition() {
  return sql`EXISTS (SELECT 1 FROM fact_articles fa WHERE fa.fact_id = p.fact_id AND fa.article_id = p.article_id AND ${evidenceCondition()})`;
}
