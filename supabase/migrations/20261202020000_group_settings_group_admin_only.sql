-- Group settings that affect everyone (chat tasks switch, scheduled summaries) belong to the GROUP's admins only.
-- A system admin/manager who is just a member of a group is an ordinary member there (owner, 02/12/2026).
-- private_groups / private_group_members were already limited to is_group_admin().
CREATE OR REPLACE FUNCTION public.can_manage_chat(_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  kind text := split_part(_key, ':', 1);
  me uuid := public.get_current_profile_id();
BEGIN
  IF me IS NULL THEN RETURN false; END IF;
  IF kind = 'group' THEN RETURN public.is_group_admin(split_part(_key, ':', 2)::uuid); END IF;
  IF public.is_admin() THEN RETURN true; END IF;
  IF kind = 'dm' THEN RETURN me::text IN (split_part(_key, ':', 2), split_part(_key, ':', 3)); END IF;
  RETURN false;
END $function$;

DROP POLICY IF EXISTS "Admins can manage scheduled summaries" ON public.scheduled_summaries;
CREATE POLICY "Admins can manage scheduled summaries" ON public.scheduled_summaries
  FOR ALL
  USING (same_company(company_id) AND is_admin() AND target_type <> 'group')
  WITH CHECK (same_company(company_id) AND is_admin() AND target_type <> 'group');
