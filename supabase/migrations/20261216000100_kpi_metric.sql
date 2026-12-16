-- Indicateurs de base (Portée, Engagement, Nouveaux abonnés, Publications faites) et indicateurs des objectifs (c_clé)
-- reconnus par leur « metric » : une seule saisie mensuelle, reprise des rapports déjà envoyés par l'application.
alter table kpi_definitions add column if not exists metric text
  check (metric is null or metric ~ '^(reach|engagement|new_followers|posts_done|c_[a-z0-9_]{1,30})$');
create unique index if not exists kpi_definitions_metric_uniq on kpi_definitions (brand_profile_id, metric) where metric is not null;
