-- G3 wrapper: execute the existing preflight in a read-only transaction.
BEGIN;
SET TRANSACTION READ ONLY;
\ir g1-readonly-preflight.sql
ROLLBACK;
