-- Group invite link (mobile "Membros" > "Link de convite"): only the group's admins create/see the link;
-- anyone of the SAME company who opens it joins the group as a member (welcome message when it is on).
CREATE TABLE IF NOT EXISTS public.group_invites (
  group_id uuid PRIMARY KEY REFERENCES public.private_groups(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Group admins read invite" ON public.group_invites FOR SELECT USING (public.is_group_admin(group_id));
CREATE POLICY "Group admins delete invite" ON public.group_invites FOR DELETE USING (public.is_group_admin(group_id));

-- Returns the group's invite token (creates it once; _regen = new token, the old link stops working).
CREATE OR REPLACE FUNCTION public.group_invite_token(_group_id uuid, _regen boolean DEFAULT false)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE t text;
BEGIN
  IF NOT public.is_group_admin(_group_id) THEN RAISE EXCEPTION 'Só administradores do grupo podem gerar o convite' USING ERRCODE = '42501'; END IF;
  IF _regen THEN DELETE FROM public.group_invites WHERE group_id = _group_id; END IF;
  SELECT token INTO t FROM public.group_invites WHERE group_id = _group_id;
  IF t IS NULL THEN
    t := replace(gen_random_uuid()::text, '-', '');
    INSERT INTO public.group_invites (group_id, token, created_by) VALUES (_group_id, t, auth.uid());
  END IF;
  RETURN t;
END $$;

-- Joins the caller to the group of the token. Returns the group id.
CREATE OR REPLACE FUNCTION public.join_group_by_invite(_token text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.private_groups; me public.profiles; who text;
BEGIN
  SELECT pg.* INTO g FROM public.group_invites i JOIN public.private_groups pg ON pg.id = i.group_id WHERE i.token = _token;
  IF g.id IS NULL THEN RAISE EXCEPTION 'CONVITE_INVALIDO: Este convite não vale mais' USING ERRCODE = '42501'; END IF;
  SELECT * INTO me FROM public.profiles WHERE user_id = auth.uid() AND company_id = g.company_id AND is_active;
  IF me.id IS NULL THEN RAISE EXCEPTION 'CONVITE_INVALIDO: Este convite é de outra empresa' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.private_group_members WHERE group_id = g.id AND user_id = auth.uid()) THEN RETURN g.id; END IF;
  INSERT INTO public.private_group_members (group_id, user_id, profile_id, role) VALUES (g.id, auth.uid(), me.id, 'member');
  IF coalesce((g.automations->>'welcome')::boolean, true) THEN
    who := split_part(coalesce(nullif(me.display_name, ''), me.name), ' ', 1);
    INSERT INTO public.private_group_messages (group_id, sender_id, content)
    VALUES (g.id, public.system_sender_id(), 'Boas-vindas, ' || who || '! 👋');
  END IF;
  RETURN g.id;
END $$;

REVOKE ALL ON FUNCTION public.group_invite_token(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_group_by_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.group_invite_token(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_by_invite(text) TO authenticated;
