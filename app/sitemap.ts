import type { MetadataRoute } from "next";
import { CATEGORIES } from "@/lib/category";
import { SITE_URL } from "@/lib/copy";
import { brandIndex, publishedRecords } from "@/lib/recalls";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/about",
    "/methodology",
    "/faq",
    "/privacy",
    "/terms",
    "/contact",
    "/disclosures",
    ...CATEGORIES.map((category) => `/category/${category.slug}`),
    ...brandIndex().map((brand) => `/brand/${brand.slug}`),
    ...publishedRecords().map((record) => `/recall/${record.id}`),
  ];
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "/" : path}` }));
}
