import { matchItem } from "@/lib/alerts/item-match";
import type { FollowKind } from "@/lib/alerts/validate";
import { categoryLabel } from "@/lib/category";
import { brandIndex, recallHaystack } from "@/lib/recalls";
import type { CategorySlug, RecallRecord } from "@/lib/types";

export interface FollowTarget {
  followKind: FollowKind;
  followKey: string;
  followValue: string;
  itemBrand?: string | null;
  itemProduct?: string | null;
  itemModel?: string | null;
}

export type MatchStrength = "model" | "possible";

/**
 * A late-posted recall still matches: the recall date is not the filter.
 * Backfill rows never match. Item model numbers are a strong match.
 * Category, brand, keyword, and name-only item hits are possible matches.
 */
export function matchStrength(record: RecallRecord, target: FollowTarget): MatchStrength | null {
  if (record.isKidProduct !== true || record.backfill) return null;
  if (target.followKind === "category") return record.category === target.followKey ? "possible" : null;
  if (target.followKind === "brand") return record.brandSlug === target.followKey ? "possible" : null;
  if (target.followKind === "keyword") {
    if (target.followKey.length < 3) return null;
    return recallHaystack(record).includes(target.followKey) ? "possible" : null;
  }
  if (target.followKind === "item") {
    return matchItem(record, {
      brand: target.itemBrand ?? "",
      product: target.itemProduct ?? "",
      model: target.itemModel ?? null,
    });
  }
  return null;
}

export function recallMatches(record: RecallRecord, target: FollowTarget): boolean {
  return matchStrength(record, target) !== null;
}

export function describeFollow(target: FollowTarget): string {
  if (target.followKind === "category") return categoryLabel(target.followValue as CategorySlug);
  if (target.followKind === "brand") {
    return brandIndex().find((brand) => brand.slug === target.followValue)?.name ?? "this brand";
  }
  if (target.followKind === "item") {
    const name = [target.itemBrand, target.itemProduct].filter(Boolean).join(" ");
    return target.itemModel ? `${name} model ${target.itemModel}` : name || target.followValue;
  }
  return target.followValue;
}
