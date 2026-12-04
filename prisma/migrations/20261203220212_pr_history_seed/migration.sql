-- Point de départ de l'historique : les records déjà saisis dans le profil.
INSERT INTO "PrHistory" ("id", "userId", "field", "value", "source", "at")
SELECT 'seed_' || md5(p."userId" || v.field), p."userId", v.field, v.value, 'profil', p."updatedAt"
FROM "Prs" p
CROSS JOIN LATERAL (VALUES
  ('arracheKg', p."arracheKg"),
  ('epauleJeteKg', p."epauleJeteKg"),
  ('backSquatKg', p."backSquatKg"),
  ('frontSquatKg', p."frontSquatKg"),
  ('souleveDeTerreKg', p."souleveDeTerreKg"),
  ('developpeCoucheKg', p."developpeCoucheKg"),
  ('developpeMilitaireKg', p."developpeMilitaireKg"),
  ('poidsDeCorpsKg', p."poidsDeCorpsKg"),
  ('row2000m', CASE WHEN p."row2000m" ~ '^\d{1,2}:[0-5]\d$' THEN split_part(p."row2000m", ':', 1)::float * 60 + split_part(p."row2000m", ':', 2)::float END),
  ('course5km', CASE WHEN p."course5km" ~ '^\d{1,2}:[0-5]\d$' THEN split_part(p."course5km", ':', 1)::float * 60 + split_part(p."course5km", ':', 2)::float END)
) AS v(field, value)
WHERE v.value IS NOT NULL;
