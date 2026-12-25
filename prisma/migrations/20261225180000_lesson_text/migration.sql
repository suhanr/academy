-- Until now a lesson's description was its reading text; from here on it is the short introduction
-- and "body" is the text. The original stays, so that the version before still shows it after a
-- rollback; a description that repeats the text is not shown as an introduction (introOf in
-- src/server/builder/model.ts).
UPDATE "Lesson" SET "body" = "description" WHERE "body" = '' AND cardinality("blocks") = 0 AND "description" ~ '\S';
