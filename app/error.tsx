"use client";

import { DISCLAIMER } from "@/lib/copy";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="content" className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl font-extrabold">This page did not load</h1>
      <p className="mt-3 text-[17px]">Try again. If it still fails, look the product up on the official CPSC or NHTSA notice.</p>
      <button type="button" onClick={() => reset()} className="mt-5 min-h-12 rounded-full bg-ink px-5 font-extrabold text-white">
        Try again
      </button>
      <p className="mt-8 text-[15px] leading-relaxed">{DISCLAIMER}</p>
    </main>
  );
}
