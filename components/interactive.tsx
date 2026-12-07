"use client";

import { useState } from "react";
import { FallbackArt } from "@/components/chrome";

export function ProductPhoto({
  src,
  alt,
  emoji,
  label,
  imgClassName = "max-h-full max-w-full object-contain",
}: {
  src?: string;
  alt: string;
  emoji: string;
  label: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <FallbackArt emoji={emoji} label={label} />;
  return (
    // Official CPSC photos are remote and already sized for the card.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={imgClassName} onError={() => setFailed(true)} />
  );
}

export function ShareButton() {
  const [note, setNote] = useState("");
  async function share() {
    const url = window.location.href;
    const title = document.title;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
    } catch {
      setNote("Copy the address from the browser bar");
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-12 items-center justify-center rounded-full bg-blush px-5 text-[15px] font-extrabold text-ink"
      >
        Share
      </button>
      {note ? <span className="sr-only" role="status">{note}</span> : null}
    </>
  );
}
