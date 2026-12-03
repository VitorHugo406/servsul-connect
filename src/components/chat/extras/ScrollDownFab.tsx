// Round "go to the latest message" button for the PC chats (sector, direct, group). Rendered as a child of the
// `.chat-history` box (position:relative); it finds the Radix ScrollArea viewport next to it, shows itself when the
// person is more than ~240px above the end and scrolls smoothly to the bottom. Counts messages that arrived while
// away from the end (`count` = current message total). Styles: chat-extras.css `.cx-down`.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export function ScrollDownFab({ count = 0, right }: { count?: number; right?: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const vp = useRef<HTMLElement | null>(null);
  const [show, setShow] = useState(false);
  const [unread, setUnread] = useState(0);
  const last = useRef(count);
  const away = useRef(false);

  useEffect(() => {
    const box = ref.current?.parentElement;
    const v = box?.querySelector('[data-radix-scroll-area-viewport]') as HTMLElement | null;
    if (!v) return;
    vp.current = v;
    let raf = 0;
    const check = () => {
      raf = 0;
      const far = v.scrollHeight - v.scrollTop - v.clientHeight > 240;
      away.current = far;
      setShow(far);
      if (!far) setUnread(0);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(check); };
    v.addEventListener('scroll', on, { passive: true });
    check();
    return () => { v.removeEventListener('scroll', on); if (raf) cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => {
    if (count > last.current && away.current) setUnread((u) => u + (count - last.current));
    last.current = count;
  }, [count]);

  const go = () => {
    const v = vp.current; if (!v) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    v.scrollTo({ top: v.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    setUnread(0);
  };

  return (
    <button ref={ref} type="button" onClick={go} className="cx-down" style={right != null ? { right } : undefined} data-on={show || undefined} tabIndex={show ? 0 : -1}
      aria-hidden={!show} aria-label="Ir para a última mensagem" title="Ir para a última mensagem">
      <ChevronDown className="h-5 w-5" />
      {unread > 0 ? <span className="cx-down-n">{unread > 99 ? '99+' : unread}</span> : null}
    </button>
  );
}
