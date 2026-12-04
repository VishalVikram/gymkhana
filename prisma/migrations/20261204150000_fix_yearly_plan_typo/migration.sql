-- Fix the plan name typo "yealy" (any capitalisation) to "Yearly".
UPDATE "Plan"
SET "name" = regexp_replace("name", 'yealy', 'Yearly', 'i')
WHERE "name" ~* 'yealy';

UPDATE "Plan"
SET "description" = regexp_replace("description", 'yealy', 'yearly', 'i')
WHERE "description" ~* 'yealy';
