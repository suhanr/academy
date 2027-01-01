-- The owner asked for one way to reach the academy, everywhere on the site: its own email address.
-- Both stay editable on the settings page.
DELETE FROM "SiteSetting" WHERE "key" = 'contact.phone';
INSERT INTO "SiteSetting" ("key", "value", "updatedAt")
VALUES ('contact.email', 'academy@suhanurrahman.com', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = EXCLUDED."updatedAt";
