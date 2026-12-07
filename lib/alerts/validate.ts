import { createHash } from "node:crypto";
import { MAX_FOLLOWS_PER_EMAIL } from "@/lib/alerts/disclaimer";
import { cleanModel, distinctiveTokens } from "@/lib/alerts/item-match";
import { CATEGORIES, categoryBySlug } from "@/lib/category";
import { brandIndex } from "@/lib/recalls";
import { normalizeSearch } from "@/lib/text";

export type FollowKind = "category" | "brand" | "keyword" | "item";

export interface FollowInput {
  followKind: FollowKind;
  followValue: string;
  followKey: string;
  itemBrand: string | null;
  itemProduct: string | null;
  itemModel: string | null;
}

export interface SignupInput {
  email: string;
  follows: FollowInput[];
}

const EMAIL =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const LEGACY_KINDS = new Set<FollowKind>(["category", "brand", "keyword"]);
const CHECK = "Check the email and what you want to follow.";

export function followKeyFor(kind: FollowKind, value: string): string {
  return kind === "keyword" ? normalizeSearch(value) : value.trim().toLowerCase();
}

export function itemFollowKey(brand: string, product: string, model: string | null): string {
  const joined = [normalizeSearch(brand), normalizeSearch(product), model ? normalizeSearch(model) : ""]
    .filter((part) => part.length > 0)
    .join(".");
  if (joined.length >= 1 && joined.length <= 80) return joined;
  return createHash("sha256").update(joined).digest("hex").slice(0, 64);
}

function cleanWords(value: string, min: number, max: number): string | null {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length < min || cleaned.length > max) return null;
  if (cleaned.includes("@")) return null;
  if (!/[a-z]/i.test(cleaned)) return null;
  if (!/^[a-z0-9][a-z0-9 .,'&+/-]*$/i.test(cleaned)) return null;
  return cleaned;
}

function cleanFollowValue(kind: FollowKind, value: string): string | null {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (kind === "category") return categoryBySlug(cleaned) ? cleaned : null;
  if (kind === "brand") {
    return brandIndex().some((brand) => brand.slug === cleaned) ? cleaned : null;
  }
  if (cleaned.length < 2 || cleaned.length > 60) return null;
  if (cleaned.includes("@")) return null;
  if (!/[a-z]/i.test(cleaned)) return null;
  if (!/^[a-z0-9][a-z0-9 .'-]*$/i.test(cleaned)) return null;
  return cleaned;
}

function legacyFollow(kind: FollowKind, value: string): FollowInput | null {
  const followValue = cleanFollowValue(kind, value);
  if (!followValue) return null;
  const followKey = followKeyFor(kind, followValue);
  if (kind === "keyword" && followKey.length < 3) return null;
  return {
    followKind: kind,
    followValue,
    followKey,
    itemBrand: null,
    itemProduct: null,
    itemModel: null,
  };
}

function itemFollow(raw: unknown): { ok: true; value: FollowInput | null } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: CHECK };
  const item = raw as Record<string, unknown>;
  for (const key of Object.keys(item)) {
    if (key !== "brand" && key !== "product" && key !== "model") return { ok: false, error: CHECK };
  }
  const brandRaw = typeof item.brand === "string" ? item.brand : "";
  const productRaw = typeof item.product === "string" ? item.product : "";
  const modelRaw = typeof item.model === "string" ? item.model : "";
  if (!brandRaw.trim() && !productRaw.trim() && !modelRaw.trim()) return { ok: true, value: null };
  const brand = cleanWords(brandRaw, 2, 60);
  const product = cleanWords(productRaw, 2, 80);
  if (!brand || !product) {
    return { ok: false, error: "Each item needs a brand and a product name." };
  }
  if (distinctiveTokens(product).length === 0) {
    return { ok: false, error: "Use the product name from the label, not only a general word like stroller." };
  }
  let model: string | null = null;
  if (modelRaw.trim()) {
    const cleaned = cleanModel(modelRaw);
    if (!cleaned.ok) return { ok: false, error: cleaned.error };
    model = cleaned.value;
  }
  return {
    ok: true,
    value: {
      followKind: "item",
      followValue: product.slice(0, 80),
      followKey: itemFollowKey(brand, product, model),
      itemBrand: brand,
      itemProduct: product,
      itemModel: model,
    },
  };
}

function dedupe(follows: FollowInput[]): FollowInput[] {
  const seen = new Set<string>();
  const out: FollowInput[] = [];
  for (const follow of follows) {
    const key = `${follow.followKind}:${follow.followKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(follow);
  }
  return out;
}

function emailOf(body: Record<string, unknown>): { ok: true; email: string } | { ok: false; error: string } {
  if (typeof body.email !== "string") return { ok: false, error: "Enter an email address." };
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return { ok: false, error: "Enter an email address." };
  return { ok: true, email };
}

function gates(body: Record<string, unknown>): { ok: true } | { ok: false; error: string } {
  if (body.adult !== true) return { ok: false, error: "Confirm that you are 18 or older." };
  if (body.disclaimer !== true) {
    return { ok: false, error: "Tick the box that alerts can be late, incomplete, or missed." };
  }
  return { ok: true };
}

export function parseSignupBody(raw: unknown): { ok: true; value: SignupInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: CHECK };
  const body = raw as Record<string, unknown>;
  const keys = Object.keys(body);
  const legacy = keys.includes("followKind") || keys.includes("followValue");
  const multi = keys.includes("categories") || keys.includes("items");
  if (legacy === multi) return { ok: false, error: CHECK };
  const allowed = legacy
    ? new Set(["email", "followKind", "followValue", "adult", "disclaimer"])
    : new Set(["email", "categories", "items", "adult", "disclaimer"]);
  for (const key of keys) {
    if (!allowed.has(key)) return { ok: false, error: CHECK };
  }
  const gated = gates(body);
  if (!gated.ok) return gated;
  const email = emailOf(body);
  if (!email.ok) return email;

  if (legacy) {
    if (typeof body.followKind !== "string" || !LEGACY_KINDS.has(body.followKind as FollowKind)) {
      return { ok: false, error: "Choose a category, brand, or product keyword." };
    }
    if (typeof body.followValue !== "string") {
      return { ok: false, error: "Choose a category, brand, or product keyword." };
    }
    const follow = legacyFollow(body.followKind as FollowKind, body.followValue);
    if (!follow) return { ok: false, error: "Choose a category, brand, or product keyword." };
    return { ok: true, value: { email: email.email, follows: [follow] } };
  }

  if (!Array.isArray(body.categories) || !Array.isArray(body.items)) {
    return { ok: false, error: CHECK };
  }
  if (body.categories.length > CATEGORIES.length || body.items.length > MAX_FOLLOWS_PER_EMAIL) {
    return { ok: false, error: "You can follow up to 20 things on one email." };
  }
  const follows: FollowInput[] = [];
  for (const category of body.categories) {
    if (typeof category !== "string") return { ok: false, error: CHECK };
    const follow = legacyFollow("category", category);
    if (!follow) return { ok: false, error: "Choose a category from the list." };
    follows.push(follow);
  }
  for (const item of body.items) {
    const follow = itemFollow(item);
    if (!follow.ok) return follow;
    if (follow.value) follows.push(follow.value);
  }
  const unique = dedupe(follows);
  if (unique.length === 0) return { ok: false, error: "Choose a category or add an item." };
  if (unique.length > MAX_FOLLOWS_PER_EMAIL) {
    return { ok: false, error: "You can follow up to 20 things on one email." };
  }
  return { ok: true, value: { email: email.email, follows: unique } };
}

export function parseEmailBody(raw: unknown): { ok: true; email: string } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Enter an email address." };
  const body = raw as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (key !== "email") return { ok: false, error: "Enter an email address." };
  }
  return emailOf(body);
}

/** Turns a browser form into the same object the JSON API accepts. */
export function signupFromForm(params: URLSearchParams): unknown {
  if (params.has("name") || params.has("child") || params.has("childName")) {
    return { name: params.get("name") ?? params.get("child") ?? params.get("childName") };
  }
  const adult = params.get("adult");
  const disclaimer = params.get("disclaimer");
  const shared = {
    email: params.get("email") ?? "",
    adult: adult === "on" || adult === "true",
    disclaimer: disclaimer === "on" || disclaimer === "true",
  };
  if (params.has("followKind")) {
    const followKind = params.get("followKind") ?? "";
    let followValue = "";
    if (followKind === "keyword") followValue = params.get("keyword") ?? "";
    if (followKind === "brand") followValue = params.get("brand") ?? "";
    if (followKind === "category") followValue = params.get("category") ?? "";
    return { ...shared, followKind, followValue };
  }
  const brands = params.getAll("itemBrand");
  const products = params.getAll("itemProduct");
  const models = params.getAll("itemModel");
  const items = brands
    .map((brand, index) => ({
      brand,
      product: products[index] ?? "",
      model: models[index] ?? "",
    }))
    .filter((item) => item.brand.trim() || item.product.trim() || item.model.trim());
  return { ...shared, categories: params.getAll("category"), items };
}

export type ManageAction = "add" | "remove" | "unsubscribe" | "delete" | "confirm";

export interface ManageInput {
  token: string;
  action: ManageAction;
  follows: FollowInput[];
  id: string | null;
  confirm: boolean;
}

export function manageFromForm(params: URLSearchParams): unknown {
  if (params.has("name") || params.has("child") || params.has("childName")) {
    return { name: params.get("name") ?? params.get("child") ?? params.get("childName") };
  }
  const brands = params.getAll("itemBrand");
  const products = params.getAll("itemProduct");
  const models = params.getAll("itemModel");
  const items = brands
    .map((brand, index) => ({
      brand,
      product: products[index] ?? "",
      model: models[index] ?? "",
    }))
    .filter((item) => item.brand.trim() || item.product.trim() || item.model.trim());
  return {
    token: params.get("token") ?? "",
    action: params.get("action") ?? "",
    categories: params.getAll("category"),
    items,
    id: params.get("id") ?? "",
    disclaimer: params.get("disclaimer") === "on" || params.get("disclaimer") === "true",
    confirm: params.get("confirm") === "on" || params.get("confirm") === "true",
  };
}

export function parseManageBody(raw: unknown): { ok: true; value: ManageInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: CHECK };
  const body = raw as Record<string, unknown>;
  const allowed = new Set(["token", "action", "categories", "items", "id", "disclaimer", "confirm"]);
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) return { ok: false, error: CHECK };
  }
  if (typeof body.token !== "string" || body.token.length < 20 || body.token.length > 4000) {
    return { ok: false, error: CHECK };
  }
  const action = body.action;
  if (action !== "add" && action !== "remove" && action !== "unsubscribe" && action !== "delete" && action !== "confirm") {
    return { ok: false, error: CHECK };
  }
  if (action === "add") {
    if (body.disclaimer !== true) {
      return { ok: false, error: "Tick the box that alerts can be late, incomplete, or missed." };
    }
    const parsed = parseSignupBody({
      email: "manage@example.com",
      adult: true,
      disclaimer: true,
      categories: body.categories,
      items: body.items,
    });
    if (!parsed.ok) return parsed;
    return {
      ok: true,
      value: { token: body.token, action, follows: parsed.value.follows, id: null, confirm: false },
    };
  }
  if (action === "remove") {
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return { ok: false, error: CHECK };
    return { ok: true, value: { token: body.token, action, follows: [], id: body.id, confirm: false } };
  }
  if (action === "unsubscribe" || action === "delete") {
    if (body.confirm !== true) return { ok: false, error: "Tick the box to confirm." };
    return { ok: true, value: { token: body.token, action, follows: [], id: null, confirm: true } };
  }
  return { ok: true, value: { token: body.token, action, follows: [], id: null, confirm: false } };
}
