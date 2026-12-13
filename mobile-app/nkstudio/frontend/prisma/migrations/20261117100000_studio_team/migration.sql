-- Team members become [{ "name": "...", "phone": null }] so each can get a WhatsApp duty message.
-- Existing names from "crew" are copied over, then "crew" is removed.
ALTER TABLE "Studio" ADD COLUMN "team" JSONB NOT NULL DEFAULT '[]';

UPDATE "Studio" s SET "team" = COALESCE(
  (SELECT jsonb_agg(jsonb_build_object('name', t.n, 'phone', NULL) ORDER BY t.o) FROM unnest(s."crew") WITH ORDINALITY AS t(n, o)),
  '[]'::jsonb
);

ALTER TABLE "Studio" DROP COLUMN "crew";
