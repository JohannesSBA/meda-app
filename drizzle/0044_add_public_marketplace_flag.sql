INSERT INTO "feature_flags" ("key") VALUES ('public_marketplace') ON CONFLICT ("key") DO NOTHING;
