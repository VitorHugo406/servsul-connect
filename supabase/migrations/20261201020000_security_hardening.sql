-- Security hardening (owner, 01/12/2026, after an anonymous attack test with the public key):
-- 1) SECURITY DEFINER functions were executable by `anon` through /rest/v1/rpc (Postgres grants EXECUTE to PUBLIC by
--    default). e.g. profile_name(<uuid>) returned a person's full name without login. Only the truly public endpoints
--    stay callable without login; every other definer function is revoked from PUBLIC/anon and granted to
--    authenticated (RLS helpers need it) and service_role. Trigger functions are unaffected (EXECUTE is only checked
--    when a trigger is created, not when it fires).
-- 2) Fixed search_path on the 4 functions the linter flagged.
-- 3) Indexes for foreign keys that had none (most are company_id, used by almost every RLS check).
DO $$
DECLARE r record;
  keep text[] := ARRAY['public_board_comment','public_board_view','public_booking_create','public_booking_view',
    'public_find_company','public_form_submit','public_form_view','public_get_company_by_slug','get_birthday_share',
    'validate_evaluation_doc','native_set_fcm','native_unregister','push_resubscribe'];
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.prosecdef AND NOT (p.proname = ANY(keep))
             AND has_function_privilege('anon', p.oid, 'EXECUTE')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', r.sig);
  END LOOP;
END $$;

-- new functions must not be executable by anon by default either
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated, service_role;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname IN ('ai_sender_id','company_payments_before_insert','ewvon_event_text','time_off_label')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', r.sig);
  END LOOP;
END $$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col, c.conrelid AS rel, c.conkey[1] AS k
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace AND array_length(c.conkey, 1) = 1
      AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1])
  LOOP
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%I)', left(replace(r.tbl::text, 'public.', '') || '_' || r.col || '_fkx', 63), r.tbl, r.col);
  END LOOP;
END $$;
