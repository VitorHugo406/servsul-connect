// RH (design-kit dk-pg): Ausências, Pesquisas (clima/eNPS), 1:1, Reconhecimento, Metas and Organograma, plus the
// company admin's "Onboarding automático" switch. The Organograma uses existing tables and is always there; the other
// tabs need migration 20261121010000 and stay hidden until it exists (useDbFeature), so nothing half-works.
import { useEffect, useState } from 'react';
import { Award, CalendarOff, ClipboardList, MessagesSquare, Network, Target, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useCompany } from '@/contexts/CompanyContext';
import { useDbColumn, useDbFeature } from '@/hooks/useDbFeature';
import { Switch } from '@/components/ui/switch';
import { companyAutoOnboarding, setCompanyAutoOnboarding } from '@/lib/onboarding';
import { useIsPeopleManager } from '@/components/rh/rhShared';
import { OrgChartTab } from '@/components/rh/OrgChartTab';
import { TimeOffTab } from '@/components/rh/TimeOffTab';
import { SurveysTab } from '@/components/rh/SurveysTab';
import { OneOnOnesTab } from '@/components/rh/OneOnOnesTab';
import { FeedbackTab } from '@/components/rh/FeedbackTab';
import { GoalsTab } from '@/components/rh/GoalsTab';

type Tab = 'timeoff' | 'surveys' | 'oneonone' | 'feedback' | 'goals' | 'org';
const KEY = 'ewvon:rh-tab';

export function RhSection() {
  const { isAdmin } = useAuth();
  const { company } = useCompany();
  const pack = useDbFeature('time_off_requests');
  const onbCol = useDbColumn('companies', 'auto_onboarding');
  const isManager = useIsPeopleManager();
  const [tab, setTab] = useState<Tab>(() => { try { return (localStorage.getItem(KEY) as Tab) || 'timeoff'; } catch { return 'timeoff'; } });
  const [onb, setOnb] = useState(false);
  useEffect(() => { try { localStorage.setItem(KEY, tab); } catch { /* storage unavailable */ } }, [tab]);
  useEffect(() => { if (onbCol && company?.id) void companyAutoOnboarding(company.id).then(setOnb); }, [onbCol, company?.id]);
  const all: [Tab, string, LucideIcon][] = [['timeoff', 'Ausências', CalendarOff], ['surveys', 'Pesquisas', ClipboardList], ['oneonone', 'Reuniões 1:1', MessagesSquare], ['feedback', 'Reconhecimento', Award], ['goals', 'Metas', Target], ['org', 'Organograma', Network]];
  const tabs = pack ? all : all.filter(([k]) => k === 'org');
  const cur: Tab = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  const toggleOnb = async (v: boolean) => {
    setOnb(v);
    try { await setCompanyAutoOnboarding(v); toast.success(v ? 'Onboarding automático ligado' : 'Onboarding automático desligado'); }
    catch { setOnb(!v); toast.error('Não foi possível alterar.'); }
  };
  // layout of the big HR suites: a fixed module menu on the left, the page on the right
  return (
    <div className="dk-pg rh-pg">
      <div className="rh-shell">
        <aside className="rh-side" aria-label="Áreas do RH">
          <div className="rh-side-h">Pessoas</div>
          <nav>
            {tabs.map(([k, l, Icon]) => <button key={k} type="button" aria-current={cur === k ? 'page' : undefined} className={cur === k ? 'on' : ''} onClick={() => setTab(k)}><Icon size={17} strokeWidth={1.8} />{l}</button>)}
          </nav>
          {isAdmin && onbCol ? (
            <div className="rh-side-f">
              <div className="rh-side-h">Configurações</div>
              <label className="rh-set" title="Ao cadastrar uma pessoa no Gerenciamento, um mural de integração é criado para ela">
                <span><b>Onboarding automático</b><small>Mural de integração para cada pessoa nova</small></span>
                <Switch checked={onb} onCheckedChange={(v) => void toggleOnb(v)} aria-label="Onboarding automático" />
              </label>
            </div>
          ) : null}
        </aside>
        <main className="rh-body">
          {cur === 'org' ? <OrgChartTab />
            : cur === 'timeoff' ? <TimeOffTab isManager={isManager} />
            : cur === 'surveys' ? <SurveysTab isManager={isManager} />
            : cur === 'oneonone' ? <OneOnOnesTab isManager={isManager} />
            : cur === 'feedback' ? <FeedbackTab />
            : <GoalsTab isManager={isManager} />}
        </main>
      </div>
    </div>
  );
}
