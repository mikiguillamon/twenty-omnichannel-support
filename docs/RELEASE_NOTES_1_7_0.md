# Omnichannel Support 1.7.0

Dashboard Studio now supports temporary exploration filters, category cross-filtering, delegated record exploration and CSV clipboard export. Temporary periods and filters are scoped to the current dashboard and do not alter its shared configuration. Record exploration validates permissions and applies the same predicates; the local fallback rejects incomplete datasets. CSV output neutralizes spreadsheet formulas in text labels.

Existing dashboard IDs, configuration, and menu links are preserved. No schema migration or n8n node upgrade is required. Native temporal aggregation and real-workspace visual verification remain separate work.
