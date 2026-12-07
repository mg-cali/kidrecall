"use client";

import { useEffect, useRef } from "react";

export function OpenOnDesktop({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const query = window.matchMedia("(min-width: 701px)");
    const apply = () => {
      element.open = query.matches;
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}

export function FilterForm({ children }: { children: React.ReactNode }) {
  return (
    <form
      action="/recalls"
      onChange={(event) => {
        event.currentTarget.requestSubmit();
      }}
    >
      {children}
    </form>
  );
}
