// A call notification can open the app before the person is signed in: remember the call for after the login.
try { const q = new URLSearchParams(location.search); const id = q.get('call'); if (id && q.get('pre') !== '1' && /^[0-9a-f-]{36}$/.test(id)) localStorage.setItem('ewvon:pending-call', JSON.stringify({ id, a: q.get('a') || '0', at: Date.now() })); } catch { /* ignore */ }
import "./lib/appMode";
import "./lib/demo/bootDemo";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { installNativeDownloadGuard } from "./lib/nativeFiles";
import { installUrlMask } from "./lib/maskUrl";
import { stashInviteParam } from "./lib/groupInvite";
import "./index.css";
import "./brand-bootstrap.css";
import "./warroom-fixes.css";
import "./chat-runtime-fixes.css";
import "./chat-ewwon.css";
import "./chat-pro.css";
import "./styles/design-kit.css";
import "./styles/warroom.css";
import "./styles/sectors.css";
import "./styles/billing.css";
import "./styles/companies.css";
import "./styles/task-murals.css";
import "./styles/notes.css";
import "./styles/people.css";
import "./styles/kit-dark.css";
import "./chat-life.css";
import "./focus-mode.css";
import "./styles/buttons.css";
import "./styles/shell-look.css";
import "./styles/dark-repair.css";
import { bootPrefsOwner } from './lib/userPrefs';

bootPrefsOwner();
if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark');
const registerServiceWorker = async () => {
  if (!('serviceWorker' in navigator)) return;
  try {
    if (import.meta.env.DEV) {
      const wasControlled = Boolean(navigator.serviceWorker.controller);
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(registration => registration.unregister()));
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.filter(name => name.startsWith('ewvor-runtime-')).map(name => caches.delete(name)));
      // One fresh navigation detaches the old worker and its stale module graph.
      if (wasControlled) window.location.reload();
      return;
    }
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    void registration.update().catch(() => undefined);
  } catch (error) {
    console.error('Service Worker registration failed:', error);
  }
};
function roundFavicon(){const link=document.querySelector("link[rel~='icon']") as HTMLLinkElement;if(!link)return;const img=new Image();img.crossOrigin='anonymous';img.onload=()=>{try{const s=32,r=8,canvas=document.createElement('canvas');canvas.width=s;canvas.height=s;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.beginPath();ctx.moveTo(r,0);ctx.lineTo(s-r,0);ctx.quadraticCurveTo(s,0,s,r);ctx.lineTo(s,s-r);ctx.quadraticCurveTo(s,s,s-r,s);ctx.lineTo(r,s);ctx.quadraticCurveTo(0,s,0,s-r);ctx.lineTo(0,r);ctx.quadraticCurveTo(0,0,r,0);ctx.closePath();ctx.clip();ctx.drawImage(img,0,0,s,s);link.href=canvas.toDataURL('image/png');}catch{}};img.src=link.href;}
roundFavicon();
const root = document.getElementById('root');
stashInviteParam();             // group invite survives the login screen
installUrlMask();   // the database address never shows in links, downloads or copied text
installNativeDownloadGuard();   // Android app: blob:/data: downloads crashed the app (APK <= 2.2.2)
if (root) createRoot(root).render(<App />);
if(document.readyState==='complete')void registerServiceWorker();else window.addEventListener('load',()=>void registerServiceWorker(),{once:true});
