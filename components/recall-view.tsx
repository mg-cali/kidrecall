import Link from "next/link";
import { AlertSignup } from "@/components/alert-signup";
import { SearchCard } from "@/components/cards";
import { FallbackArt, SeverityTag } from "@/components/chrome";
import { OpenOnDesktop } from "@/components/forms";
import { ProductPhoto, ShareButton } from "@/components/interactive";
import { categoryBySlug } from "@/lib/category";
import { DISCLAIMER, noticeLabel, sourceBadge, sourceLabel } from "@/lib/copy";
import { formatLong } from "@/lib/dates";
import { remedyLabel, whatToDoNow } from "@/lib/remedy";
import { isOfficialHttpUrl } from "@/lib/text";
import { isWarning, type RecallRecord } from "@/lib/types";

export function RecallView({
  record,
  related,
  checkedLabel,
  alertsEnabled = false,
}: {
  record: RecallRecord;
  related: RecallRecord[];
  checkedLabel: string;
  alertsEnabled?: boolean;
}) {
  const category = categoryBySlug(record.category);
  const warning = isWarning(record);
  const official = isOfficialHttpUrl(record.officialUrl) ? record.officialUrl : "https://www.cpsc.gov/Recalls";
  const units = record.products.find((product) => product.units)?.units || "Not listed";
  const todo = whatToDoNow(record.remedyText);
  const border = record.severity === "high" ? "border-high" : "border-medium";

  return (
    <article className="mx-auto max-w-[1280px] px-8 pb-6 pt-1 max-[700px]:flex max-[700px]:flex-col max-[700px]:px-3.5">
      <p className="my-4 flex justify-between text-sm max-[700px]:order-1 max-[700px]:my-2">
        <Link href="/recalls" className="font-extrabold text-blue no-underline">‹ Back to results</Link>
        <span className="text-muted max-[700px]:hidden">
          Home / Recalls / <span data-official="true">{record.shortTitle}</span>
        </span>
      </p>

      <div
        className={`mb-4 rounded-2xl px-4 py-3 font-extrabold max-[700px]:hidden ${
          record.severity === "high" ? "bg-high text-white" : "bg-medium text-ink"
        }`}
      >
        <span aria-hidden="true">⚠ </span>
        {warning
          ? `${record.severity === "high" ? "High" : "Medium"}-severity warning: CPSC has told people to stop using this product. The seller has not agreed to a recall.`
          : `${record.severity === "high" ? "High" : "Medium"}-severity recall: official guidance may recommend you stop using this product immediately.`}
      </div>

      <header className="mb-3.5 grid grid-cols-[1fr_240px] items-start gap-7 max-[700px]:order-3 max-[700px]:grid-cols-[1fr_90px] max-[700px]:gap-3">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight max-[700px]:text-[19px]" data-official="true">
            {record.title}
          </h1>
          <p className="mt-1 text-muted" data-official="true">{record.shortTitle}</p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            <span
              className={
                warning
                  ? "rounded-full bg-[#fff1c2] px-2.5 py-0.5 text-[13px] font-bold text-[#7a4e00]"
                  : "rounded-full bg-[#dff1ff] px-2.5 py-0.5 text-[13px] font-bold text-[#1d5aa8]"
              }
            >
              {sourceBadge(record.source)}
            </span>
            <Link href={`/brand/${record.brandSlug}`} className="rounded-full bg-blush px-2.5 py-0.5 text-[13px] font-bold text-[#a8401f] no-underline" data-official="true">
              {record.displayBrand}
            </Link>
            <Link href={`/category/${record.category}`} className="rounded-full bg-[#f1ede6] px-2.5 py-0.5 text-[13px] font-bold no-underline">{category?.label}</Link>
            <span className="rounded-full bg-[#f1ede6] px-2.5 py-0.5 text-[13px] font-bold">{formatLong(record.recallDate)}</span>
            <span className="rounded-full bg-[#f1ede6] px-2.5 py-0.5 text-[13px] font-bold">#{record.sourceRecallId}</span>
          </p>
        </div>
        <div className="grid h-[200px] place-items-center overflow-hidden rounded-3xl bg-white shadow-[0_4px_18px_#2b254012] max-[700px]:h-[90px] max-[700px]:rounded-[14px]">
          {record.images[0] ? (
            <ProductPhoto
              src={record.images[0]}
              alt="Product photo from the official notice"
              emoji={category?.emoji ?? "📦"}
              label={record.displayBrand}
              imgClassName="max-h-[200px] max-w-full object-contain max-[700px]:max-h-[90px]"
            />
          ) : (
            <FallbackArt emoji={category?.emoji ?? "🚗"} label={record.displayBrand} />
          )}
        </div>
      </header>

      <section
        aria-labelledby="what-now"
        className={`mb-4 rounded-3xl border-[3px] bg-white px-5 py-4 max-[700px]:order-2 max-[700px]:mb-3 max-[700px]:rounded-[18px] max-[700px]:px-4 ${border}`}
      >
        <SeverityTag severity={record.severity} />
        <h2 id="what-now" className="mb-1 mt-2 text-xl font-extrabold max-[700px]:text-lg">What to do now</h2>
        <p className="mb-3 text-[17px] font-bold max-[700px]:text-base" data-official="true">{todo}</p>
        <div className="flex gap-2.5 max-[700px]:grid max-[700px]:grid-cols-[2fr_1fr]">
          <a
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-5 font-extrabold text-white no-underline"
            href={official}
            target="_blank"
            rel="noopener noreferrer"
          >
            {noticeLabel(record.source)} ↗
          </a>
          <ShareButton />
        </div>
      </section>

      <div className="grid grid-cols-[1fr_320px] items-start gap-7 max-[700px]:order-4 max-[700px]:grid-cols-1 max-[700px]:gap-0">
        <div>
          <section className="mb-4 rounded-3xl bg-white px-6 py-5 shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:px-4">
            <h2 className="text-xl font-extrabold">{warning ? "Warning summary" : "Recall summary"}</h2>
            <p className="mb-3 text-[13px] text-muted">
              {warning
                ? "Details below are from the official U.S. CPSC warning."
                : `Details below are from the official ${sourceLabel(record.source)} recall notice.`}
            </p>
            <h3 className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">Hazard</h3>
            <p data-official="true">{record.hazardText || "See the official notice."}</p>
            <div className="my-3.5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#fff7ef] px-3.5 py-3">
                <small className="block text-xs font-bold uppercase tracking-wider text-muted">Units affected</small>
                <b className="text-xl max-[700px]:text-base" data-official="true">{units}</b>
              </div>
              <div className="rounded-2xl bg-[#fff7ef] px-3.5 py-3">
                <small className="block text-xs font-bold uppercase tracking-wider text-muted">Date announced</small>
                <b className="text-xl max-[700px]:text-base">{formatLong(record.recallDate)}</b>
                {record.alternateRecallDate ? (
                  <p className="mt-1 text-xs font-normal normal-case tracking-normal text-muted">
                    Campaign lookup date. The NHTSA bulk file lists {formatLong(record.alternateRecallDate)}.
                  </p>
                ) : null}
              </div>
            </div>
            {warning ? (
              <div className="rounded-xl border-l-[5px] border-[#e0b000] bg-[#fff8e1] px-4 py-3">
                <small className="block text-xs font-bold uppercase tracking-wider text-muted">What CPSC says to do</small>
                <p className="mt-1" data-official="true">{record.remedyText || "See the official warning."}</p>
                <p className="mt-2">The seller has not agreed to a recall, so there is no refund, repair or replacement through a recall.</p>
              </div>
            ) : (
              <div className="rounded-xl border-l-[5px] border-blue bg-[#f2f8ff] px-4 py-3">
                <small className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Remedy <span className="ml-1.5 rounded bg-blue px-2 py-0.5 text-xs font-bold normal-case tracking-normal text-white">{remedyLabel(record.remedyType)}</span>
                </small>
                <p className="mt-1" data-official="true">{record.remedyText || "See the official notice."}</p>
              </div>
            )}
          </section>

          <section className="mb-4 rounded-3xl bg-white px-6 py-5 shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:px-4">
            <h2 className="text-xl font-extrabold">What to do</h2>
            <ol className="steps">
              <li>
                <b>Follow the official guidance</b>
                <p className="text-[15px] text-[#4a4360]">Read the official {sourceLabel(record.source)} notice. Stop using the product unless the notice says otherwise.</p>
              </li>
              <li>
                <b>Contact the manufacturer</b>
                <p className="text-[15px] text-[#4a4360]">Use the contact details in the official notice.</p>
              </li>
              <li>
                <b>Register your product</b>
                <p className="text-[15px] text-[#4a4360]">Register with the manufacturer so you hear about future recalls directly.</p>
              </li>
            </ol>
          </section>

          <section className="mb-4 rounded-3xl bg-white px-6 py-5 shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:px-4">
            <OpenOnDesktop>
              <summary className="cursor-pointer text-xl font-extrabold">Product details</summary>
              <table className="mt-2.5 w-full border-collapse text-[15px]">
                <tbody>
                  <Detail label={warning ? "Warning number" : "Recall number"} value={record.sourceRecallId} official />
                  <Detail label="Brand" value={record.displayBrand} official />
                  <Detail label="Product" value={record.shortTitle} official />
                  <Detail label="Units affected" value={units} official />
                  <Detail label="Where sold" value={record.retailers.join(" ") || "See the official notice"} official />
                  <Detail label={warning ? "Warning date" : "Recall date"} value={formatLong(record.recallDate)} />
                  <Detail label="Category" value={category?.label ?? "Other"} />
                  <Detail label="Source" value={sourceLabel(record.source)} />
                </tbody>
              </table>
              {record.products.length > 0 ? (
                <>
                  <h3 className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">Models</h3>
                  <ul className="mt-1 max-h-80 list-disc overflow-auto pl-5" data-official="true">
                    {record.products.map((product) => (
                      <li key={`${product.name}-${product.partNumber}`}>
                        {product.name}
                        {product.model ? ` — model ${product.model}` : ""}
                        {product.partNumber ? ` — part ${product.partNumber}` : ""}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <h3 className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">Description</h3>
              <p data-official="true">{record.description || "See the official notice."}</p>
              {record.injuriesText ? (
                <>
                  <h3 className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">Injuries</h3>
                  <p data-official="true">{record.injuriesText}</p>
                </>
              ) : null}
            </OpenOnDesktop>
          </section>

          <section className="mb-4 rounded-3xl bg-white px-6 py-5 shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:px-4">
            <OpenOnDesktop>
              <summary className="cursor-pointer text-xl font-extrabold">Manufacturer contact</summary>
              <p className="mt-2" data-official="true">{record.contact || "See the official notice for contact details."}</p>
            </OpenOnDesktop>
          </section>

          <div className="mb-4 rounded-[20px] bg-[#fff1c2] px-4 py-3.5 text-sm">
            <b>⚠ Data disclaimer</b>
            <p className="mt-1">{DISCLAIMER}</p>
          </div>
        </div>

        <aside className="flex flex-col gap-4 max-[700px]:gap-2">
          <AlertSignup
            enabled={alertsEnabled}
            preset={{ categorySlug: record.category, brandName: record.displayBrand }}
          />
          <div className="rounded-3xl bg-white p-5 shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:p-3">
            <b>Have this product?</b>
            <p className="my-1.5 text-[15px] max-[700px]:text-[13px]">Check the model number on the label, then follow the steps in the official notice.</p>
            <a
              href={official}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-ink px-3 text-center text-[15px] font-extrabold text-white no-underline max-[700px]:min-h-10 max-[700px]:text-[13px]"
            >
              {warning ? "Open official warning" : "Open official notice"}
            </a>
          </div>
        </aside>
      </div>

      {related.length > 0 ? (
        <section className="max-[700px]:order-5">
          <h2 className="mb-3.5 mt-7 text-2xl font-extrabold max-[700px]:mt-4 max-[700px]:text-xl">Related recalls</h2>
          <div className="grid grid-cols-3 gap-5 max-[700px]:grid-cols-1 max-[700px]:gap-2.5">
            {related.map((item) => (
              <SearchCard key={item.id} record={item} />
            ))}
          </div>
        </section>
      ) : null}

      <p className="my-5 text-sm text-muted max-[700px]:order-6">
        {warning
          ? `Source: ${sourceLabel(record.source)}, warning #${record.sourceRecallId}. Warning date: ${formatLong(record.recallDate)}. Last checked by KidRecall: ${checkedLabel}.`
          : `Source: ${sourceLabel(record.source)}, recall #${record.sourceRecallId}. Recall date: ${formatLong(record.recallDate)}. Last checked by KidRecall: ${checkedLabel}.`}
      </p>
    </article>
  );
}

function Detail({ label, value, official = false }: { label: string; value: string; official?: boolean }) {
  return (
    <tr className="border-b border-[#f1ede6]">
      <th className="w-[36%] py-2 pr-3 text-left align-top text-xs font-bold uppercase tracking-wider text-muted">{label}</th>
      <td className="py-2 align-top" {...(official ? { "data-official": "true" } : {})}>{value}</td>
    </tr>
  );
}
