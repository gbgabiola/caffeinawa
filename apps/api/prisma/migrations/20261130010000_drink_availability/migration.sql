-- Preserve order snapshots; only current menu configuration changes.
UPDATE "Coffee" SET "options" = jsonb_set("options", '{addOns}', '[]'::jsonb), "updatedAt" = CURRENT_TIMESTAMP
WHERE "category" = 'non_coffee' AND jsonb_typeof("options") = 'object';
UPDATE "Coffee" SET "options" = jsonb_set("options", '{temperatures}', '["cold"]'::jsonb), "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" IN ('caff0000-0000-4000-8000-000000000011', 'caff0000-0000-4000-8000-000000000012') AND jsonb_typeof("options") = 'object';
