// Keeps public.payroll_tax_tables up to date from the official pages, so the Dash payroll panel
// (net payroll estimate) never needs a code change when INSS or IRRF tables change.
//   INSS: gov.br/inss "Tabela de contribuição mensal" (employee brackets)
//   IRRF: gov.br/receitafederal "tabelas/<year>" (monthly brackets, dependent deduction, simplified discount,
//         Lei 15.270 monthly reduction)
// Values are only written when they pass sanity checks; otherwise the last good table stays and the super
// admin is told through Comunicados. Called by pg_cron (x-billing-cron) or manually by the super admin.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SYSTEM_SENDER_ID = '00000000-0000-0000-0000-0000000000c1';
const ADMIN_COMPANY_ID = '00000000-0000-0000-0000-0000000000a1';
const INSS_URL = 'https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal';
const IR_URL = (y: number) => `https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/${y}`;
const headers = { 'Content-Type': 'application/json' };
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers });

const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
async function pageText(url: string): Promise<string | null> {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ewvon-tables/1.0)' } });
  if (!r.ok) return null;
  const html = await r.text();
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
}

function parseInss(t: string) {
  const a = t.indexOf('Para Empregado');
  if (a < 0) throw new Error('INSS: seção de empregado não encontrada');
  const b = t.indexOf('Para Contribuinte Individual', a);
  const sec = t.slice(a, b > a ? b : a + 1500);
  const br = [...sec.matchAll(/R\$\s*([\d.]+,\d{2})\s+(\d+(?:,\d+)?)\s*%/g)].map((m) => [num(m[1]), num(m[2]) / 100]);
  if (br.length < 3 || br.length > 6) throw new Error(`INSS: ${br.length} faixas lidas`);
  for (let i = 0; i < br.length; i++) {
    const [hi, r] = br[i];
    if (!(r > 0.03 && r < 0.3) || !(hi > 500 && hi < 100000) || (i && (hi <= br[i - 1][0] || r < br[i - 1][1]))) throw new Error('INSS: faixas fora do padrão');
  }
  return { brackets: br };
}

function parseIrrf(t: string) {
  const a = t.indexOf('Tabela de Incidência Mensal');
  if (a < 0) throw new Error('IRRF: tabela mensal não encontrada');
  const b = t.indexOf('Incidência Anual', a);
  const sec = t.slice(a, b > a ? b : a + 3000);
  const first = sec.match(/Até R\$\s*([\d.]+,\d{2})\s*-\s*-/);
  if (!first) throw new Error('IRRF: primeira faixa não encontrada');
  const mid = [...sec.matchAll(/até R\$\s*([\d.]+,\d{2})\s+(\d+(?:,\d+)?)\s*%\s+R\$\s*([\d.]+,\d{2})/gi)].map((m) => [num(m[1]), num(m[2]) / 100, num(m[3])]);
  const top = sec.match(/Acima de R\$\s*([\d.]+,\d{2})\s+(\d+(?:,\d+)?)\s*%\s+R\$\s*([\d.]+,\d{2})/i);
  if (!top || mid.length < 2) throw new Error('IRRF: faixas incompletas');
  const brackets: (number | null)[][] = [[num(first[1]), 0, 0], ...mid, [null, num(top[2]) / 100, num(top[3])]];
  for (let i = 1; i < brackets.length; i++) {
    const [, r, d] = brackets[i] as number[];
    if (!(r > 0.03 && r < 0.4) || !(d >= 0 && d < 5000)) throw new Error('IRRF: faixas fora do padrão');
  }
  const dep = sec.match(/Dedução mensal por dependente:\s*R\$\s*([\d.]+,\d{2})/i);
  const simp = sec.match(/desconto simplificado:\s*R\$\s*([\d.]+,\d{2})/i);
  if (!dep || !simp) throw new Error('IRRF: dedução por dependente ou desconto simplificado não encontrado');
  let red: Record<string, number> | null = null;
  const rs = sec.indexOf('Tabela de Redução Mensal');
  if (rs >= 0) {
    const r = sec.slice(rs, rs + 900);
    const full = r.match(/até R\$\s*([\d.]+,\d{2})\s+até R\$\s*([\d.]+,\d{2})/i);
    const lin = r.match(/R\$\s*([\d.]+,\d{2})\s*[-–]\s*\(\s*(\d+,\d+)\s*x/i);
    const lim = r.match(/de R\$\s*[\d.]+,\d{2}\s+até R\$\s*([\d.]+,\d{2})\s+R\$/i);
    if (!full || !lin || !lim) throw new Error('IRRF: tabela de redução em formato desconhecido');
    red = { full: num(full[1]), max: num(full[2]), a: num(lin[1]), b: num(lin[2]), lim: num(lim[1]) };
    if (!(red.lim > red.full && red.a > 0 && red.b > 0 && red.b < 1)) throw new Error('IRRF: redução fora do padrão');
  }
  return { brackets, dep: num(dep[1]), simp: num(simp[1]), red };
}

async function superAdminProfile() {
  const { data: supers } = await admin.from('user_roles').select('user_id').eq('role', 'super_admin');
  const ids = (supers ?? []).map((r: any) => r.user_id);
  if (!ids.length) return null;
  const { data } = await admin.from('profiles').select('id').in('user_id', ids).eq('company_id', ADMIN_COMPANY_ID).order('created_at').limit(1).maybeSingle();
  return data as { id: string } | null;
}
async function tellSuperAdmin(text: string) {
  const sa = await superAdminProfile();
  if (!sa) return;
  await admin.from('direct_messages').insert({ sender_id: SYSTEM_SENDER_ID, receiver_id: sa.id, content: text, company_id: ADMIN_COMPANY_ID });
}

async function run() {
  const year = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 4));
  const errors: string[] = [];
  const it = await pageText(INSS_URL);
  let inss: any = null;
  try { if (!it) throw new Error('INSS: página indisponível'); inss = parseInss(it); } catch (e) { errors.push(String((e as Error).message)); }
  // the Receita publishes one page per year; fall back to last year's page until the new one exists
  let irrf: any = null, irYear = year;
  for (const y of [year, year - 1]) {
    const t = await pageText(IR_URL(y));
    if (!t) continue;
    try { irrf = parseIrrf(t); irYear = y; break; } catch (e) { errors.push(String((e as Error).message)); break; }
  }
  if (!irrf && !errors.some((e) => e.startsWith('IRRF'))) errors.push('IRRF: página indisponível');

  const { data: cur } = await admin.from('payroll_tax_tables').select('*').order('year', { ascending: false }).limit(1).maybeSingle();
  if (!inss && !irrf) {
    await tellSuperAdmin(`*Tabelas de INSS e IR não foram atualizadas*\n\n${errors.join('\n')}\n\nO Dash continua usando as tabelas de ${cur?.year ?? 'antes'}. Confira se as páginas oficiais mudaram de formato.`);
    return { updated: false, errors };
  }
  const next = { year, inss: inss ?? cur?.inss, irrf: irrf ?? cur?.irrf, sources: { inss: INSS_URL, irrf: IR_URL(irYear) }, fetched_at: new Date().toISOString() };
  if (!next.inss || !next.irrf) return { updated: false, errors };
  const same = cur && cur.year === year && JSON.stringify(cur.inss) === JSON.stringify(next.inss) && JSON.stringify(cur.irrf) === JSON.stringify(next.irrf);
  if (same) { await admin.from('payroll_tax_tables').update({ fetched_at: next.fetched_at }).eq('year', year); }
  else {
    const { error } = await admin.from('payroll_tax_tables').upsert({ ...next, updated_at: new Date().toISOString() });
    if (error) throw error;
    if (cur) await tellSuperAdmin(`*Tabelas de INSS e IR atualizadas*\n\nO Dash passou a usar as tabelas oficiais de ${year} para estimar a folha líquida.${errors.length ? '\n\nAvisos: ' + errors.join('; ') : ''}`);
  }
  if (errors.length && same) await tellSuperAdmin(`*Atenção às tabelas de INSS e IR*\n\n${errors.join('\n')}\n\nA parte que falhou continua com os valores anteriores.`);
  return { updated: !same, year, errors };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  let allowed = false;
  const secret = req.headers.get('x-billing-cron') || '';
  if (secret) { const { data } = await admin.rpc('billing_cron_secret_ok', { _secret: secret }); allowed = data === true; }
  if (!allowed) {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = token ? await admin.auth.getUser(token) : { data: { user: null } } as any;
    if (u?.user) { const { data: r } = await admin.from('user_roles').select('role').eq('user_id', u.user.id).eq('role', 'super_admin').maybeSingle(); allowed = !!r; }
  }
  if (!allowed) return reply({ error: 'Unauthorized' }, 401);
  try { return reply({ ok: true, ...(await run()) }); }
  catch (e) { console.error('payroll-tables-sync', e); return reply({ error: 'Erro interno' }, 500); }
});
