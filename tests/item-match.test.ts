import { describe, expect, it } from "vitest";
import { matchItem } from "@/lib/alerts/item-match";
import { matchStrength } from "@/lib/alerts/match";
import { parseSignupBody } from "@/lib/alerts/validate";
import { publishedRecords } from "@/lib/recalls";
import type { RecallRecord } from "@/lib/types";

function live(id: string): RecallRecord {
  const record = publishedRecords().find((item) => item.id === id);
  if (!record) throw new Error(`missing ${id}`);
  return { ...structuredClone(record), backfill: false };
}

describe("item recall matching", () => {
  it("matches a normalized model number from CPSC and NHTSA text", () => {
    const bead = live("cpsc-26689");
    expect(matchItem(bead, { brand: "Guangzhou Yide Toys", product: "TooyBing", model: "TB-MZWJ" })).toBe("model");
    expect(matchItem(bead, { brand: "Yide", product: "TooyBing", model: "tb-mzwj" })).toBe("model");

    const walker = live("cpsc-26721");
    expect(matchItem(walker, { brand: "Kmaier", product: "Infant Walkers", model: "RV001" })).toBe("model");
    expect(matchItem(walker, { brand: "Kmaier", product: "Infant Walkers", model: "Model No.: RV001" })).toBe("model");

    const stool = live("cpsc-26651");
    expect(matchItem(stool, { brand: "Harppa", product: "Nordi", model: "HANS0002" })).toBe("model");

    const graco = live("nhtsa-26c003000");
    expect(
      matchItem(graco, { brand: "Graco", product: "SnugRide Turn & Slide", model: "NWL0001630143" }),
    ).toBe("model");
    expect(matchItem(graco, { brand: "Graco", product: "SnugRide", model: "NWL-0001630143" })).toBe("model");
  });

  it("marks a brand and product name, with no model number, as a possible match", () => {
    const graco = live("nhtsa-26c003000");
    expect(matchItem(graco, { brand: "Graco", product: "SnugRide Turn & Slide", model: null })).toBe("possible");
    expect(matchItem(graco, { brand: "Graco", product: "SnugRide", model: null })).toBe("possible");

    const titan = live("nhtsa-26c001000");
    expect(matchItem(titan, { brand: "Evenflo", product: "Titan", model: null })).toBe("possible");

    const fisher = live("cpsc-25216");
    expect(matchItem(fisher, { brand: "Fisher-Price", product: "SnugaPuppy", model: null })).toBe("possible");
  });

  it("does not treat a nearby product, a short brand, or a generic name as a match", () => {
    const litemax = live("nhtsa-26c002000");
    const titan = live("nhtsa-26c001000");
    const titan65 = live("nhtsa-25c008000");
    expect(matchItem(titan, { brand: "Evenflo", product: "Litemax", model: null })).toBeNull();
    expect(matchItem(litemax, { brand: "Evenflo", product: "Titan", model: null })).toBeNull();
    expect(matchItem(titan65, { brand: "Evenflo", product: "Titan", model: null })).toBeNull();
    expect(matchItem(titan65, { brand: "Evenflo", product: "Titan 65", model: null })).toBe("possible");

    const graco = live("nhtsa-26c003000");
    expect(matchItem(graco, { brand: "Britax", product: "SnugRide", model: null })).toBeNull();
    expect(matchItem(graco, { brand: "Graco", product: "stroller", model: null })).toBeNull();
    expect(matchItem(live("cpsc-25216"), { brand: "Fisher", product: "SnugaPuppy", model: null })).toBeNull();
    expect(matchItem(live("nhtsa-26c006000"), { brand: "Brit", product: "B-Safe", model: null })).toBeNull();

    expect(
      parseSignupBody({
        email: "parent@example.com",
        adult: true,
        disclaimer: true,
        categories: [],
        items: [{ brand: "Graco", product: "stroller", model: "" }],
      }).ok,
    ).toBe(false);
  });

  it("does not match a substring, a unit count, an id number, or the wrong model", () => {
    const graco = live("nhtsa-26c003000");
    expect(matchItem(graco, { brand: "Graco", product: "SnugRide", model: "1630" })).toBeNull();
    expect(matchItem(graco, { brand: "Graco", product: "SnugRide", model: "NOPE1234" })).toBeNull();

    const rawr = live("cpsc-26671");
    expect(matchItem(rawr, { brand: "Okabesini", product: "Little Rawr", model: "C-MBE-024" })).toBe("model");
    expect(matchItem(rawr, { brand: "Okabesini", product: "Little Rawr", model: "X004Q55E07" })).toBeNull();
    expect(matchItem(rawr, { brand: "Okabesini", product: "Little Rawr", model: "2180" })).toBeNull();

    const sticks = live("cpsc-26654");
    expect(matchItem(sticks, { brand: "Joyin", product: "Sloosh Dive Sticks", model: "40041" })).toBe("model");
    expect(matchItem(sticks, { brand: "Joyin", product: "Sloosh Dive Sticks", model: "4004" })).toBeNull();
    expect(matchItem(sticks, { brand: "Joyin", product: "Sloosh Dive Sticks", model: "404000" })).toBeNull();

    expect(matchItem({ ...graco, backfill: true }, { brand: "Graco", product: "SnugRide", model: "NWL0001630143" })).toBeNull();
    expect(matchStrength(graco, {
      followKind: "item",
      followKey: "graco.snugride",
      followValue: "SnugRide",
      itemBrand: "Graco",
      itemProduct: "SnugRide",
      itemModel: null,
    })).toBe("possible");
  });
});
