-- Organograma montado à mão (owner, 30/11/2026: "montado de forma manual e não puxado do sistema, pois muitas vezes
-- vai ficar errado do que o real"). Cada caixa é um nó: cargo/área, a pessoa que ocupa (colaborador do sistema, nome
-- livre ou vaga em aberto) e a caixa acima dela. Todos da empresa veem; só administradores editam.
CREATE TABLE IF NOT EXISTS public.org_chart_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.org_chart_nodes(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  person_name text CHECK (person_name IS NULL OR char_length(person_name) <= 120),
  vacant boolean NOT NULL DEFAULT false,
  color text CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$'),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_chart_nodes_company_idx ON public.org_chart_nodes(company_id, parent_id, position);

DROP TRIGGER IF EXISTS set_company_id_default ON public.org_chart_nodes;
CREATE TRIGGER set_company_id_default BEFORE INSERT ON public.org_chart_nodes FOR EACH ROW EXECUTE FUNCTION public.set_company_id_default();

-- the box above must be of the same company, the person must be of the same company, and a box can never end up
-- below itself
CREATE OR REPLACE FUNCTION public.org_chart_node_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cur uuid; hops int := 0;
BEGIN
  NEW.updated_at := now();
  IF NEW.profile_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM profiles WHERE id = NEW.profile_id AND company_id = NEW.company_id) THEN
    RAISE EXCEPTION 'ORGANOGRAMA: pessoa de outra empresa';
  END IF;
  IF NEW.parent_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM org_chart_nodes WHERE id = NEW.parent_id AND company_id = NEW.company_id) THEN
      RAISE EXCEPTION 'ORGANOGRAMA: caixa superior inválida';
    END IF;
    cur := NEW.parent_id;
    WHILE cur IS NOT NULL AND hops < 200 LOOP
      IF cur = NEW.id THEN RAISE EXCEPTION 'ORGANOGRAMA: uma caixa não pode ficar abaixo dela mesma'; END IF;
      SELECT parent_id INTO cur FROM org_chart_nodes WHERE id = cur; hops := hops + 1;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS org_chart_node_guard ON public.org_chart_nodes;
CREATE TRIGGER org_chart_node_guard BEFORE INSERT OR UPDATE ON public.org_chart_nodes FOR EACH ROW EXECUTE FUNCTION public.org_chart_node_guard();

ALTER TABLE public.org_chart_nodes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_chart_nodes_read ON public.org_chart_nodes;
CREATE POLICY org_chart_nodes_read ON public.org_chart_nodes FOR SELECT TO authenticated USING (company_id = public.current_company_id());
DROP POLICY IF EXISTS org_chart_nodes_write ON public.org_chart_nodes;
CREATE POLICY org_chart_nodes_write ON public.org_chart_nodes FOR ALL TO authenticated
  USING (company_id = public.current_company_id() AND public.is_admin())
  WITH CHECK (company_id = public.current_company_id() AND public.is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_chart_nodes TO authenticated;
