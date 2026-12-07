import Link from "next/link";
import { ProductPhoto } from "@/components/interactive";
import { categoryBySlug } from "@/lib/category";
import { formatLong, formatShort } from "@/lib/dates";
import { isWarning, type RecallRecord } from "@/lib/types";

function WarningBadge() {
  return (
    <span className="inline-flex rounded-full bg-[#fff1c2] px-2.5 py-0.5 text-[12px] font-bold text-[#7a4e00]">
      CPSC warning, no recall
    </span>
  );
}
import { SeverityTag } from "@/components/chrome";

function photoAlt(): string {
  return "Product photo from the official notice";
}

export function HomeCard({ record, hiddenOnPhone = false }: { record: RecallRecord; hiddenOnPhone?: boolean }) {
  const category = categoryBySlug(record.category);
  return (
    <Link
      href={`/recall/${record.id}`}
      className={`block rounded-[26px] bg-white p-3.5 pb-4 text-inherit no-underline shadow-[0_4px_18px_#2b254012] max-[640px]:grid max-[640px]:grid-cols-[84px_1fr] max-[640px]:items-center max-[640px]:gap-x-3 max-[640px]:rounded-[18px] max-[640px]:p-2.5 ${
        record.severity === "high"
          ? "border-t-[6px] border-high max-[640px]:border-t-0 max-[640px]:border-l-[6px]"
          : "border-t-[6px] border-medium max-[640px]:border-t-0 max-[640px]:border-l-[6px]"
      } ${hiddenOnPhone ? "max-[640px]:hidden" : ""}`}
    >
      <div className="grid h-40 place-items-center overflow-hidden rounded-[18px] bg-[#f6f2ec] max-[640px]:row-span-4 max-[640px]:h-[84px] max-[640px]:rounded-xl">
        <ProductPhoto
          src={record.images[0]}
          alt={photoAlt()}
          emoji={category?.emoji ?? "📦"}
          label={record.displayBrand}
          imgClassName="max-h-40 max-w-full object-contain max-[640px]:max-h-[84px]"
        />
      </div>
      <div className="max-[640px]:contents">
        <span className="mb-1 mt-3 inline-flex flex-wrap gap-1.5 max-[640px]:mb-0.5 max-[640px]:mt-0">
          <SeverityTag severity={record.severity} compact />
          {isWarning(record) ? <WarningBadge /> : null}
        </span>
        <h3 className="mt-1 text-[17px] font-extrabold leading-snug max-[640px]:mt-0.5 max-[640px]:text-[15px]" data-official="true">
          {record.shortTitle}
        </h3>
        <p className="text-sm text-muted" data-official="true">{record.displayBrand}</p>
        <p className="mt-1 text-sm text-[#6b6480] max-[640px]:mt-0">{formatShort(record.recallDate)}</p>
      </div>
    </Link>
  );
}

export function SearchCard({ record }: { record: RecallRecord }) {
  const category = categoryBySlug(record.category);
  return (
    <Link
      href={`/recall/${record.id}`}
      className={`flex flex-col overflow-hidden rounded-3xl bg-white text-inherit no-underline shadow-[0_4px_18px_#2b254012] max-[700px]:flex-row max-[700px]:rounded-[18px] ${
        record.severity === "high"
          ? "border-t-[6px] border-high max-[700px]:border-t-0 max-[700px]:border-l-[6px]"
          : "border-t-[6px] border-medium max-[700px]:border-t-0 max-[700px]:border-l-[6px]"
      }`}
    >
      <div className="relative grid h-[190px] place-items-center bg-[#f6f2ec] max-[700px]:h-auto max-[700px]:min-h-[110px] max-[700px]:w-24 max-[700px]:shrink-0">
        <ProductPhoto
          src={record.images[0]}
          alt={photoAlt()}
          emoji={category?.emoji ?? "📦"}
          label={record.displayBrand}
          imgClassName="max-h-[190px] max-w-full object-contain max-[700px]:max-h-[110px]"
        />
        <span className="absolute left-3 top-3 max-[700px]:hidden">
          <SeverityTag severity={record.severity} />
        </span>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5 max-[700px]:px-3 max-[700px]:py-2.5">
        <span className="mb-1 hidden flex-wrap gap-1.5 self-start max-[700px]:inline-flex">
          <SeverityTag severity={record.severity} compact />
          {isWarning(record) ? <WarningBadge /> : null}
        </span>
        {isWarning(record) ? (
          <span className="mb-1 inline-flex max-[700px]:hidden">
            <WarningBadge />
          </span>
        ) : null}
        <h3 className="text-[16.5px] font-extrabold leading-snug max-[700px]:text-[14.5px]" data-official="true">
          {record.title}
        </h3>
        <p className="mt-1 text-sm text-muted max-[700px]:hidden" data-official="true">
          {record.shortTitle}
        </p>
        <p className="mt-2.5 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-blush px-2.5 py-0.5 text-[13px] font-bold text-[#a8401f] max-[700px]:text-[11.5px]" data-official="true">
            {record.displayBrand}
          </span>
          <span className="rounded-full bg-[#f1ede6] px-2.5 py-0.5 text-[13px] font-bold max-[700px]:hidden">
            {category?.label}
          </span>
        </p>
        <p className="mt-auto flex items-center justify-between border-t border-[#f1ede6] pt-2.5 text-sm text-muted">
          <span>{formatLong(record.recallDate)}</span>
          <span className="font-extrabold text-blue">View details ›</span>
        </p>
      </div>
    </Link>
  );
}
