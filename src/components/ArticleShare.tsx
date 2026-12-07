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
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M20.5 3.5A11 11 0 0 0 2.1 17.2L1 23l5.9-1.1A11 11 0 0 0 20.5 3.5zM12 20.4a8.4 8.4 0 0 1-4.3-1.2l-.3-.2-3.2.9.9-3.1-.2-.3A8.4 8.4 0 1 1 12 20.4zm4.6-6.3c-.3-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.9 6.9 0 0 1-2-1.3 7.6 7.6 0 0 1-1.4-1.8c-.1-.2 0-.4.1-.5l.6-.7.2-.4c0-.1 0-.3-.1-.4l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.9 2.3 1 2.5c.1.2 1.7 2.6 4.1 3.6 1.5.6 2.1.6 2.8.5.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.2-.3-.2-.6-.3z"
      />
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
  "share-whatsapp inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#25D366] font-semibold text-white transition hover:bg-[#1ebe57] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]";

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
        <WhatsAppIcon className="h-[18px] w-[18px]" />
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
