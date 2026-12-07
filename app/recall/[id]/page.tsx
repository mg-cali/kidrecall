import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";
import { RecallView } from "@/components/recall-view";
import { alertsConfigured } from "@/lib/alerts/config";
import { getRecall, loadDatabase, metaDescription, relatedRecalls } from "@/lib/recalls";
import { pageTitle, recallCanonical, recallJsonLd } from "@/lib/schema";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const record = getRecall(id);
  if (!record) return { title: "Recall not found" };
  const description = metaDescription(record);
  const canonical = recallCanonical(record.id);
  return {
    title: { absolute: pageTitle(record) },
    description,
    alternates: { canonical },
    openGraph: { title: record.title, description, url: canonical },
  };
}

export default async function RecallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const record = getRecall(id);
  if (!record) notFound();
  await connection();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <InnerPage>
      <RecallView
        record={record}
        related={relatedRecalls(record)}
        checkedLabel={loadDatabase().lastCheckedLabel}
        alertsEnabled={alertsConfigured()}
      />
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: recallJsonLd(record) }}
      />
    </InnerPage>
  );
}
