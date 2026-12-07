import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AlertSignup } from "@/components/alert-signup";
import { SearchCard } from "@/components/cards";
import { InnerPage } from "@/components/chrome";
import { alertsConfigured } from "@/lib/alerts/config";
import { CATEGORIES, categoryBySlug } from "@/lib/category";
import { categoryIntro, recallsForCategory } from "@/lib/recalls";
import type { CategorySlug } from "@/lib/types";

const SLUGS = new Set<CategorySlug>(CATEGORIES.map((category) => category.slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = categoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: `${category.label} recalls`,
    description: categoryIntro(category.slug),
    alternates: { canonical: `/category/${category.slug}` },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUGS.has(slug as CategorySlug)) notFound();
  await connection();
  const category = categoryBySlug(slug)!;
  const records = recallsForCategory(category.slug);
  return (
    <InnerPage>
      <div className="mx-auto max-w-[1280px] px-8 py-8 max-[700px]:px-3.5">
        <p className="text-sm font-extrabold text-blue">US recalls</p>
        <h1 className="mt-1 text-3xl font-extrabold max-[700px]:text-2xl">{category.label}</h1>
        <p className="mt-2 max-w-2xl text-[17px]">{categoryIntro(category.slug)}</p>
        <p className="mt-2 text-sm text-muted">{records.length} published recalls</p>
        <div className="mt-6 max-w-xl">
          <AlertSignup enabled={alertsConfigured()} preset={{ categorySlug: category.slug }} />
        </div>
        {records.length === 0 ? (
          <p className="mt-6 rounded-3xl bg-white p-6">No published recalls in this category yet.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-5 max-[700px]:grid-cols-1">
            {records.map((record) => (
              <SearchCard key={record.id} record={record} />
            ))}
          </div>
        )}
      </div>
    </InnerPage>
  );
}
