INSERT INTO "feature_flags" ("key") VALUES ('partner_onboarding') ON CONFLICT ("key") DO NOTHING;
