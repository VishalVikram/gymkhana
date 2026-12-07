-- Fix the spelling "discription" in plan descriptions.
UPDATE "Plan"
SET "description" = regexp_replace("description", 'discription', 'description', 'gi')
WHERE "description" ~* 'discription';
