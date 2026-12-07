import Link from "next/link";
import { CATEGORIES } from "@/lib/category";
import { COPYRIGHT_YEAR, DATA_SOURCE_LINE, DISCLAIMER } from "@/lib/copy";
import type { Severity } from "@/lib/types";

export function Logo({ className = "text-2xl", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <Link
      href="/"
      className={`font-['Trebuchet_MS',sans-serif] font-extrabold tracking-tight no-underline ${onDark ? "text-[#ff8f78]" : "text-coral"} ${className}`}
    >
      kid<b className={`font-extrabold ${onDark ? "text-[#8eb6f5]" : "text-blue"}`}>recall</b>
    </Link>
  );
}

export function SeverityTag({
  severity,
  compact = false,
}: {
  severity: Severity;
  compact?: boolean;
}) {
  const label = severity === "high" ? "High risk" : "Medium risk";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[10px] font-black uppercase tracking-wide ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-[13px]"
      } ${severity === "high" ? "bg-high text-white" : "bg-medium text-ink"}`}
    >
      <b aria-hidden="true">⚠</b>
      <span>{label}</span>
    </span>
  );
}

export function Disclaimer({ className = "" }: { className?: string }) {
  return <p className={className}>{DISCLAIMER}</p>;
}

function SearchIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-4 w-4 shrink-0 max-[360px]:h-3.5 max-[360px]:w-3.5"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function HeaderSearchLink({ active = false }: { active?: boolean }) {
  return (
    <Link
      href="/recalls"
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-bold no-underline max-[360px]:gap-1 max-[360px]:px-2.5 max-[360px]:text-sm ${
        active
          ? "bg-[#dff1ff] text-[#1d5aa8]"
          : "border border-[#e8ddd0] bg-white text-ink"
      }`}
    >
      <SearchIcon />
      Search
    </Link>
  );
}

export function HomeHeader() {
  return (
    <header>
      <div className="mx-auto flex h-[84px] max-w-[1280px] items-center justify-between gap-2 px-10 max-[640px]:h-14 max-[640px]:px-3 max-[360px]:gap-1.5 max-[360px]:px-2.5">
        <Logo className="shrink-0 text-[28px] max-[640px]:text-[22px] max-[360px]:text-xl" />
        <div className="flex shrink-0 items-center gap-2 max-[360px]:gap-1.5">
          <HeaderSearchLink />
          <Link
            href="/alerts"
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-[15px] font-bold text-white no-underline max-[640px]:px-3.5 max-[640px]:text-sm max-[360px]:px-3"
          >
            Free alerts
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteHeader({ active }: { active?: "search" | "recent" }) {
  const link = "rounded-full px-4 py-2 text-[15px] font-bold no-underline";
  return (
    <header className="border-b border-[#f0e8dc] bg-white">
      <div className="mx-auto flex h-[68px] max-w-[1280px] items-center gap-6 px-8 max-[700px]:h-14 max-[700px]:gap-2 max-[700px]:px-3 max-[360px]:gap-1.5 max-[360px]:px-2.5">
        <Logo className="shrink-0 max-[360px]:text-xl" />
        <nav className="mx-auto flex gap-1.5 max-[700px]:hidden" aria-label="Primary">
          <Link
            href="/recalls"
            aria-current={active === "recent" ? "page" : undefined}
            className={`${link} ${active === "recent" ? "bg-[#dff1ff] text-[#1d5aa8]" : ""}`}
          >
            Recent recalls
          </Link>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-3 text-[15px] font-bold max-[700px]:gap-1.5 max-[360px]:gap-1.5">
          <HeaderSearchLink active={active === "search"} />
          <Link href="/alerts/manage" className="no-underline max-[700px]:hidden">
            Manage alerts
          </Link>
          <Link
            href="/alerts"
            className="inline-flex min-h-11 items-center rounded-full bg-coral px-5 font-extrabold text-white no-underline max-[700px]:px-3.5 max-[700px]:text-sm max-[360px]:px-3"
          >
            Free alerts
          </Link>
        </div>
      </div>
    </header>
  );
}

export function FooterNav() {
  const links = [
    ["/about", "About"],
    ["/methodology", "How we check"],
    ["/faq", "FAQ"],
    ["/contact", "Contact"],
    ["/privacy", "Privacy"],
    ["/terms", "Terms"],
    ["/disclosures", "Disclosures"],
    ["/alerts/manage", "Manage alerts"],
  ] as const;
  return (
    <nav className="flex flex-wrap gap-x-5 gap-y-2 font-bold" aria-label="Footer">
      {links.map(([href, label]) => (
        <Link key={href} href={href} className="no-underline">
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function HomeFooter() {
  return (
    <footer className="mt-8 rounded-t-[32px] bg-ink px-10 py-8 text-[15px] leading-relaxed text-[#f1eef8] max-[640px]:rounded-t-[20px] max-[640px]:px-3.5 max-[640px]:py-5">
      <div className="mx-auto max-w-[1280px]">
        <FooterNav />
        <Disclaimer className="mt-4" />
        <p className="mt-2 text-[#f4f1fa]">{DATA_SOURCE_LINE}</p>
      </div>
    </footer>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-10 rounded-t-[32px] bg-ink px-8 pb-5 pt-7 text-[#f4f1fa] max-[700px]:rounded-t-[20px] max-[700px]:px-3.5">
      <div className="mx-auto max-w-[1280px]">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <Logo onDark />
            <p className="mt-1 text-[15px]">Free recall search for US baby and kids products.</p>
          </div>
          <FooterNav />
          <p className="rounded-full bg-[#3d3557] px-3.5 py-1.5 text-[15px]">Data from U.S. CPSC and NHTSA</p>
        </div>
        <Disclaimer className="mt-4 border-t border-[#4a4266] pt-4 text-[15px] leading-relaxed text-[#f4f1fa]" />
        <p className="mt-3 text-sm text-[#d8d2e8]">© {COPYRIGHT_YEAR} KidRecall</p>
      </div>
    </footer>
  );
}

export function InnerPage({
  children,
  active,
}: {
  children: React.ReactNode;
  active?: "search" | "recent";
}) {
  return (
    <>
      <SiteHeader active={active} />
      <main id="content">{children}</main>
      <SiteFooter />
    </>
  );
}

export function CategoryTiles() {
  return (
    <div className="grid grid-cols-5 gap-3.5 max-[640px]:gap-1.5">
      {["car-seats", "strollers", "cribs-sleep", "toys", "feeding"]
        .map((slug) => CATEGORIES.find((category) => category.slug === slug)!)
        .map((category) => (
        <Link
          key={category.slug}
          href={`/category/${category.slug}`}
          style={{ background: category.tint }}
          className="rounded-3xl px-2 py-4 text-center text-[15px] font-extrabold no-underline max-[640px]:rounded-[14px] max-[640px]:px-0.5 max-[640px]:py-2 max-[640px]:text-[11.5px] max-[640px]:leading-tight"
        >
          <span className="mb-1 block text-[34px] max-[640px]:mb-0 max-[640px]:text-[22px]" aria-hidden="true">
            {category.emoji}
          </span>
          {category.label}
        </Link>
      ))}
    </div>
  );
}

export function FallbackArt({ emoji, label }: { emoji: string; label: string }) {
  return (
    <div
      role="img"
      aria-label="No product photo in the official notice"
      className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-br from-[#fff1c2] to-blush p-2 text-center"
    >
      <span className="text-4xl" aria-hidden="true">{emoji}</span>
      <b className="text-xs" data-official="true">{label}</b>
      <small className="text-[11px] font-bold text-[#a8401f]">No photo in the notice</small>
    </div>
  );
}
