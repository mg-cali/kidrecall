import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchCard } from "@/components/cards";
import { InnerPage } from "@/components/chrome";
import { brandIndex, recallsForBrand } from "@/lib/recalls";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = brandIndex().find((item) => item.slug === slug);
  if (!brand) return { title: "Brand not found" };
  return {
    title: `${brand.name} recalls`,
    description: "Published US kids' product recalls for this brand, with the remedy and a link to the official notice.",
    alternates: { canonical: `/brand/${brand.slug}` },
  };
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = brandIndex().find((item) => item.slug === slug);
  if (!brand) notFound();
  const records = recallsForBrand(slug);
  return (
    <InnerPage>
      <div className="mx-auto max-w-[1280px] px-8 py-8 max-[700px]:px-3.5">
        <p className="text-sm font-extrabold text-blue">
          <Link href="/recalls" className="no-underline">All recalls</Link>
        </p>
        <h1 className="mt-1 text-3xl font-extrabold max-[700px]:text-2xl" data-official="true">{brand.name}</h1>
        <p className="mt-2 max-w-2xl text-[17px]">
          {records.length} published US recalls that name this brand. Open one to read the remedy and the official notice.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-5 max-[700px]:grid-cols-1">
          {records.map((record) => (
            <SearchCard key={record.id} record={record} />
          ))}
        </div>
      </div>
    </InnerPage>
  );
}
