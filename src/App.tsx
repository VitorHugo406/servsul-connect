import { MfaGate } from '@/components/security/TwoFactor';
import { OfflineScreen } from "@/components/common/OfflineScreen";
import { luminance } from '@/lib/branding';
import { AppDialogHost } from '@/components/common/AppDialogHost';
import { isInstalledApp } from "@/lib/appMode";
import { lazyWithRetry } from "@/lib/lazyRetry";
import { initE2E } from "@/lib/e2e";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { Suspense, useEffect, useState } from "react";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CompanyProvider } from "@/contexts/CompanyContext";
import { DemoTimer } from "@/components/demo/DemoTimer";
import { EwwonLoader, BootCurtain } from "@/components/common/EwwonLoader";
import { FloatingNoteProvider } from "@/contexts/FloatingNoteContext";
import { supabase } from "@/integrations/supabase/client";
import { applyBrand, getCachedBrand } from "@/lib/branding";
import { SuspendedGate } from "@/components/common/SuspendedGate";
import { AdminBirthdayPdfGuard } from "@/components/birthday/AdminBirthdayPdfGuard";
import { Building2, Check, Loader2, X } from "lucide-react";
import { CookieBanner } from "@/components/legal/CookieBanner";
import { LegalGate } from "@/components/legal/LegalGate";
import { UpdatePrompt } from "@/components/legal/UpdatePrompt";

// Recarrega uma única vez quando um pedaço antigo do app ficou em cache (deploy novo)
const Index = lazyWithRetry(() => import("./pages/Index"));
// public pages: loaded only when opened, so they never weigh on the system's first load
const PublicBoard = lazyWithRetry(() => import('@/pages/PublicBoard'));
const PublicForm = lazyWithRetry(() => import('@/pages/PublicForm'));
const PublicBooking = lazyWithRetry(() => import('@/pages/PublicBooking'));
const RoomCheckin = lazyWithRetry(() => import('@/pages/RoomCheckin'));
const HelpCenter = lazyWithRetry(() => import('@/pages/HelpCenter').then((m) => ({ default: m.HelpCenter })));
const StatusPage = lazyWithRetry(() => import('@/pages/HelpCenter').then((m) => ({ default: m.StatusPage })));
const DevDocs = lazyWithRetry(() => import('@/pages/DevDocs').then((m) => ({ default: m.DevDocs })));
const SecurityPage = lazyWithRetry(() => import('@/pages/DevDocs').then((m) => ({ default: m.SecurityPage })));
const GuideCenter = lazyWithRetry(() => import('@/pages/GuideCenter'));
const ValidateDocument = lazyWithRetry(() => import("./pages/ValidateDocument"));
const DownloadData = lazyWithRetry(() => import("./pages/DownloadData"));
const LandingPage = lazyWithRetry(() => import("./pages/LandingPage"));
const Auth = lazyWithRetry(() => import("./pages/Auth"));
const SelectCompany = lazyWithRetry(() => import("./pages/SelectCompany"));
const BirthdayShare = lazyWithRetry(() => import("./pages/BirthdayShare"));
const Subscribe = lazyWithRetry(() => import("./pages/Subscribe"));
const Legal = lazyWithRetry(() => import("./pages/Legal"));
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));
const EwwonLogin = lazyWithRetry(() => import("./components/ewwon/EwwonLogin"));

const queryClient = new QueryClient();
function LoadingScreen({ message }: { message?: string }) { return <EwwonLoader message={message} />; }
function CompanyBrandGate({ children }: { children: React.ReactNode }) {
  const [searchParams] = useSearchParams(); const companySlug = searchParams.get('company'); const [ready, setReady] = useState(false);
  useEffect(() => { let cancelled = false; const load = async () => { if (!companySlug) { setReady(true); return; } const cached = getCachedBrand(); let cachedForSlug: any = null; try { const raw = localStorage.getItem(`nuvexa:public-company:${companySlug.toLowerCase()}`); if (raw) cachedForSlug = JSON.parse(raw); } catch {} if (cachedForSlug?.primary_color && cachedForSlug?.secondary_color) applyBrand(cachedForSlug); else if (cached?.slug === companySlug && cached?.primary_color && cached?.secondary_color) applyBrand(cached); try { const { data, error } = await (supabase as any).rpc('public_get_company_by_slug', { _slug: companySlug }); const row = Array.isArray(data) ? data[0] : data; if (cancelled) return; if (!error && row?.primary_color && row?.secondary_color) { applyBrand(row); try { localStorage.setItem(`nuvexa:public-company:${companySlug.toLowerCase()}`, JSON.stringify(row)); localStorage.setItem('nuvexa:last-company', JSON.stringify(row)); } catch {} setReady(true); } else if (cachedForSlug?.primary_color && cachedForSlug?.secondary_color) setReady(true); else setReady(false); } catch { if (!cancelled && cachedForSlug?.primary_color && cachedForSlug?.secondary_color) setReady(true); } }; void load(); return () => { cancelled = true; }; }, [companySlug]);
  if (!ready) return <LoadingScreen />; return <>{children}</>;
}
function PublicRoute({ children }: { children: React.ReactNode }) { const { user, loading, verifying } = useAuth(); if (loading) return <LoadingScreen />; if (user && !verifying) return <Navigate to="/" replace />; return <>{children}</>; }
function RootRoute() {
  const { user, loading, verifying } = useAuth();
  if (loading || verifying) return <LoadingScreen />;
  if (user) return <Index />;
  // Installed app: straight to the login; the marketing home page is only for the browser.
  if (isInstalledApp()) return <Navigate to="/select-company" replace />;
  return <LandingPage />;
}
function PersistentAccessNavigation() {
  const location = useLocation();
  const [state, setState] = useState<{status:string; company:any}>({status:'idle',company:null});
  const slug = new URLSearchParams(location.search).get('company');
  useEffect(() => {
    const update = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail) setState(detail);
    };
    window.addEventListener('ewvon-access-state', update);
    return () => window.removeEventListener('ewvon-access-state', update);
  }, []);
  useEffect(() => {
    if (location.pathname !== '/auth' || !slug) return;
    let cancelled = false;
    const load = async () => {
      try {
        const cachedRaw = localStorage.getItem('ewvor:public-company:' + slug.toLowerCase());
        if (cachedRaw) {
          const company = JSON.parse(cachedRaw);
          if (!cancelled && company?.primary_color) setState({status:'found',company});
        }
        const {data,error} = await (supabase as any).rpc('public_get_company_by_slug',{_slug:slug});
        const company = Array.isArray(data) ? data[0] : data;
        if (!cancelled && !error && company?.primary_color) setState({status:'found',company});
      } catch {}
    };
    void load();
    return () => { cancelled = true; };
  }, [location.pathname,slug]);
  const active = location.pathname === '/auth' || location.pathname === '/select-company';
  if (!active) return null;
  const company = state.company;
  const status = state.status;
  const className = 'ewvon-access-nav ' + (status === 'found' ? 'is-found' : status === 'searching' ? 'is-searching' : status === 'not-found' ? 'is-not-found' : 'is-idle');
  return <div className={className} style={company ? ({'--company-accent':company.primary_color,'--company-secondary':company.secondary_color,'--company-accent-fg':(luminance(company.primary_color)+luminance(company.secondary_color||company.primary_color))/2>0.36?'#111111':'#ffffff'} as any) : undefined} aria-live="polite">
    <a href="/select-company" className="ewvon-access-nav-brand"><span className="ewvon-access-nav-mark">e</span><span>ewvon</span></a>
    <div className="ewvon-access-nav-state">
      {status === 'searching' || status === 'idle' ? <><Loader2 size={14} className="animate-spin"/><span>{status === 'idle' ? 'Procurando empresa' : 'Procurando empresa'}</span></> : status === 'not-found' ? <><X size={14}/><span>Empresa Não Encontrada</span></> : company ? <><span className="ewvon-access-nav-company-logo">{company.logo_url ? <img src={company.logo_url} alt=""/> : <Building2 size={16}/>}</span><span className="ewvon-access-nav-company-name">{company.name}</span><Check size={14}/></> : <><Loader2 size={14} className="animate-spin"/><span>Procurando empresa</span></>}
    </div>
  </div>;
}
function AppRoutes() {
  const location = useLocation();
  const full = new URLSearchParams(location.search).get('full') === '1';
  // Phones get the Ewwon login (company + e-mail/password); "full=1" keeps the complete form (sign-up).
  // The new login (company + user) is used on every screen size; ?full=1 opens the complete form.
  const mobileLogin = !full;
  const authContent = mobileLogin ? <PublicRoute><EwwonLogin /></PublicRoute> : <PublicRoute><Auth /></PublicRoute>;
  return <>{mobileLogin ? null : <PersistentAccessNavigation />}<Suspense fallback={<LoadingScreen />}><AdminBirthdayPdfGuard /><E2EBoot /><LegalGate /><MfaGate /><SuspendedGate /><UpdatePrompt /><CookieBanner /><Routes><Route path="/" element={<RootRoute />} /><Route path="/auth" element={!mobileLogin && location.search.includes('company=') ? <CompanyBrandGate>{authContent}</CompanyBrandGate> : authContent} /><Route path="/select-company" element={mobileLogin ? authContent : <PublicRoute><SelectCompany /></PublicRoute>} /><Route path="/birthday-report" element={<BirthdayShare />} /><Route path="/b/:id" element={<BirthdayShare />} /><Route path="/validar" element={<ValidateDocument />} /><Route path="/baixar-dados" element={<DownloadData />} /><Route path="/termos" element={<Legal doc="termos" />} /><Route path="/privacidade" element={<Legal doc="privacidade" />} /><Route path="/cookies" element={<Legal doc="cookies" />} /><Route path="/dpa" element={<Legal doc="dpa" />} /><Route path="/reembolso" element={<Legal doc="reembolso" />} /><Route path="/ajuda" element={<HelpCenter />} /><Route path="/desenvolvedores" element={<DevDocs />} /><Route path="/seguranca" element={<SecurityPage />} /><Route path="/guia" element={<GuideCenter />} /><Route path="/guia/:slug" element={<GuideCenter />} /><Route path="/m/:token" element={<PublicBoard />} /><Route path="/f/:token" element={<PublicForm />} /><Route path="/agendar/:token" element={<PublicBooking />} /><Route path="/sala/checkin/:token" element={<RoomCheckin />} /><Route path="/status" element={<StatusPage />} /><Route path="/acessibilidade" element={<Legal doc="acessibilidade" />} /><Route path="/assinar" element={<Subscribe />} /><Route path="/assinar/retorno" element={<Subscribe />} /><Route path="*" element={<RootRoute />} /></Routes></Suspense></>;
}
function E2EBoot() { const { profile } = useAuth(); useEffect(() => { if (profile?.id) initE2E(profile.id); }, [profile?.id]); return null; }
function AppShell() { return <><DemoTimer /><AuthProvider><CompanyProvider><FloatingNoteProvider><AppRoutes /></FloatingNoteProvider></CompanyProvider></AuthProvider></>; }
const App = () => (<QueryClientProvider client={queryClient}><TooltipProvider><Toaster /><Sonner /><AppDialogHost /><BrowserRouter><AppShell /></BrowserRouter><BootCurtain /><OfflineScreen /></TooltipProvider></QueryClientProvider>);
export default App;
