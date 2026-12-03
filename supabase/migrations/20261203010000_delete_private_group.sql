-- Excluir grupo (PC e app): only the GROUP's admins. Messages, members, reads and the
-- invite go by FK cascade; data keyed by 'group:<id>' is removed here too.
CREATE OR REPLACE FUNCTION public.delete_private_group(_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE k text := 'group:' || _group_id::text;
BEGIN
  IF NOT public.is_group_admin(_group_id) THEN
    RAISE EXCEPTION 'GRUPO_SEM_PERMISSAO: Só administradores do grupo podem excluir o grupo';
  END IF;
  DELETE FROM public.chat_pins WHERE conv_key = k;
  DELETE FROM public.chat_member_prefs WHERE chat_key = k;
  DELETE FROM public.chat_settings WHERE chat_key = k;
  DELETE FROM public.scheduled_messages WHERE conv_key = k;
  DELETE FROM public.scheduled_summaries WHERE target_type = 'group' AND target_id = _group_id;
  DELETE FROM public.private_groups WHERE id = _group_id;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_private_group(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_private_group(uuid) TO authenticated;
