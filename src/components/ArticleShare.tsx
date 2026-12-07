"use client";

import { useEffect, useState } from "react";

type Variant = "tools" | "banner";

type Props = {
  title: string;
  url: string;
  variant?: Variant;
};

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px]" fill="none">
      <path
        d="M10 13a5 5 0 0 0 7.54.54l2.12-2.12a5 5 0 0 0-7.07-7.07L11.2 5.7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14 11a5 5 0 0 0-7.54-.54L4.34 12.6a5 5 0 0 0 7.07 7.07l1.4-1.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px]" fill="none">
      <circle cx="18" cy="5" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="6" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18" cy="19" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.1 10.9 15.8 6.7M8.1 13.1l7.7 4.2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px]" fill="none">
      <path
        d="M5 12.5 9.5 17 19 7.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const iconButton =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--bg-elevated)] text-[var(--text)] transition hover:border-[var(--gold)] hover:text-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]";

const whatsAppButton =
  "share-whatsapp inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#25D366] font-semibold text-[#fff] transition hover:bg-[#1ebe57] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]";

export function ArticleShare({ title, url, variant = "tools" }: Props) {
  const [copied, setCopied] = useState(false);
  const message = `${title}\n${url}`;
  const whatsAppHref = `https://wa.me/?text=${encodeURIComponent(message)}`;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyLink() {
    let copiedOk = false;
    try {
      await navigator.clipboard.writeText(url);
      copiedOk = true;
    } catch {
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.left = "-9999px";
      document.body.appendChild(field);
      field.focus();
      field.select();
      try {
        copiedOk = document.execCommand("copy");
      } catch {
        copiedOk = false;
      }
      field.remove();
    }
    if (copiedOk) setCopied(true);
  }

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyLink();
  }

  const tools = (
    <>
      <a
        href={whatsAppHref}
        target="_blank"
        rel="noopener noreferrer"
        className={variant === "banner" ? `${whatsAppButton} px-3.5 text-sm` : `${whatsAppButton} w-10`}
        aria-label="Mandar no WhatsApp"
      >
        <WhatsAppIcon className="h-5 w-5" />
        {variant === "banner" ? <span>Mandar no WhatsApp</span> : null}
      </a>
      <button
        type="button"
        className={iconButton}
        onClick={copyLink}
        aria-label={copied ? "Link copiado" : "Copiar link"}
      >
        {copied ? <CheckIcon /> : <LinkIcon />}
      </button>
      <button type="button" className={iconButton} onClick={share} aria-label="Compartilhar">
        <ShareIcon />
      </button>
    </>
  );

  if (variant === "banner") {
    return (
      <div className="article-share mt-10 rounded-2xl bg-[var(--bg-soft)] px-4 py-4 sm:px-5">
        <p className="text-[0.95rem] font-medium text-[var(--text)]">
          Gostou? Manda pra quem vai curtir:
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Compartilhar matéria">
          {tools}
        </div>
        <p className="sr-only" aria-live="polite">
          {copied ? "Link copiado" : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2" role="group" aria-label="Compartilhar matéria">
      {tools}
      <p className="sr-only" aria-live="polite">
        {copied ? "Link copiado" : ""}
      </p>
    </div>
  );
}
