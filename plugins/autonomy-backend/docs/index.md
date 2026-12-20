# Autonomy Backend Plugin

Manages component autonomy policies (`CRAWL`, `WALK`, `RUN`) and risk tiers (`low`, `medium`, `critical`) in PostgreSQL/SQLite.

## Endpoints

- `GET /api/autonomy/entities/:kind/:namespace/:name` — Fetch component autonomy configuration and evaluation helpers.
- `PUT /api/autonomy/entities/:kind/:namespace/:name` — Update autonomy tier with role enforcement (`tech-leads`, `platform-team`, `security-approvers`) and append-only `autonomy_audit_log`.
- `POST /api/autonomy/evaluate` — Evaluate action requests (`allow`, `needs_approval`, `deny`) for Backstage plugins and `agent-platform` OPA checks.
- `GET /api/autonomy/audit` — Query append-only policy change history.
