-- Payroll tax tables used by the Dash payroll panel to estimate the net payroll (employee INSS + IRRF).
-- Filled and kept up to date by the edge function `payroll-tables-sync`, which reads the official pages
-- (gov.br/inss and gov.br/receitafederal) twice a month; clients only read.
CREATE TABLE IF NOT EXISTS public.payroll_tax_tables (
  year        int PRIMARY KEY,
  inss        jsonb NOT NULL,   -- {"brackets":[[upper, rate], ...]}  (progressive, last upper = ceiling)
  irrf        jsonb NOT NULL,   -- {"brackets":[[upper|null, rate, deduction], ...], "dep":..., "simp":..., "red":{"full","max","a","b","lim"}|null}
  sources     jsonb,
  fetched_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payroll_tax_tables ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payroll_tax_tables_read ON public.payroll_tax_tables;
CREATE POLICY payroll_tax_tables_read ON public.payroll_tax_tables FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.payroll_tax_tables FROM anon;
GRANT SELECT ON public.payroll_tax_tables TO authenticated;

-- 2026 values (Portaria Interministerial MPS/MF nº 13/2026; Receita Federal, Lei 15.191/2025 and Lei 15.270/2025)
INSERT INTO public.payroll_tax_tables (year, inss, irrf, sources) VALUES (
  2026,
  '{"brackets":[[1621.00,0.075],[2902.84,0.09],[4354.27,0.12],[8475.55,0.14]]}',
  '{"brackets":[[2428.80,0,0],[2826.65,0.075,182.16],[3751.05,0.15,394.16],[4664.68,0.225,675.49],[null,0.275,908.73]],"dep":189.59,"simp":607.20,"red":{"full":5000.00,"max":312.89,"a":978.62,"b":0.133145,"lim":7350.00}}',
  '{"inss":"https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal","irrf":"https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026"}'
) ON CONFLICT (year) DO NOTHING;

-- Twice a month (days 1 and 15, 06:23 São Paulo) the function re-reads the official pages.
SELECT cron.unschedule('ewvon-payroll-tables') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ewvon-payroll-tables');
SELECT cron.schedule('ewvon-payroll-tables', '23 9 1,15 * *', $cron$
  SELECT net.http_post(
    url := 'https://scslfueixmuolkmgdslk.supabase.co/functions/v1/payroll-tables-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-billing-cron', s.decrypted_secret),
    body := '{}'::jsonb
  ) FROM vault.decrypted_secrets s WHERE s.name = 'billing_cron_secret'
$cron$);
