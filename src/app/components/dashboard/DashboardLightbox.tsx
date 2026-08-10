import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

type LightboxDetail = { src: string; alt: string; trigger?: HTMLElement | null; label?: string };
const OPEN_EVENT = "mira:open-dashboard-lightbox";

export function openDashboardLightbox(src: string, alt: string, trigger?: HTMLElement | null, label?: string) {
  window.dispatchEvent(new CustomEvent<LightboxDetail>(OPEN_EVENT, { detail: { src, alt, trigger, label } }));
}

export function DashboardLightbox() {
  const [image, setImage] = useState<LightboxDetail | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const close = () => { setImage(null); window.setTimeout(() => restoreFocusRef.current?.focus(), 0); };

  useEffect(() => {
    const open = (event: Event) => { const detail = (event as CustomEvent<LightboxDetail>).detail; restoreFocusRef.current = detail.trigger ?? (document.activeElement as HTMLElement | null); setImage(detail); };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    if (!image) return;
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    closeRef.current?.focus();
    return () => { document.body.style.overflow = previousOverflow; document.body.style.paddingRight = previousPadding; };
  }, [image]);

  if (!image) return null;
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "Tab") { event.preventDefault(); closeRef.current?.focus(); }
  };
  return <div className="dashboard-lightbox" role="dialog" aria-modal="true" aria-label="Dashboard image preview" onKeyDown={handleKeyDown} onPointerDown={(event) => { if (event.target === event.currentTarget) close(); }}>{image.label&&<span className="dashboard-lightbox__label">{image.label}</span>}<button ref={closeRef} className="dashboard-lightbox__close" type="button" aria-label="Close dashboard preview" onClick={close}><X size={24}/></button><img className="dashboard-lightbox__image" src={image.src} alt={image.alt}/></div>;
}
