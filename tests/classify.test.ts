import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import overrides from "@/config/classification-overrides.json";
import { runAlertJob } from "@/lib/alerts/job";
import { createMemoryStore } from "@/lib/alerts/memory-store";
import { recallMatches } from "@/lib/alerts/match";
import { requestAlert, confirmAlert } from "@/lib/alerts/actions";
import { classifyCategory } from "@/lib/category";
import { classifyKidProduct, classifyRecall, isCombinedRecallTitle } from "@/lib/classify";
import { getRecall, loadDatabase, publishedRecords } from "@/lib/recalls";
import type { RecallRecord } from "@/lib/types";

const publishedBefore = JSON.parse(readFileSync("tests/fixtures/published-ids.json", "utf8")) as string[];

const huffyTitle =
  "Huffy Recalls Children's Ride-On Tonka Dump Trucks Due to Fire and Burn Hazards Sondiko Butane Torches Recalled Due to Risk of Serious Injury or Death from Burn and Fire Hazards";
const coolerTitle =
  "Arctic Zone Titan Pro Coolers Recalled Due to Risk of Serious Injury or Death from Burn Hazard; Violates Mandatory Flammability Standards for Children's Sleepwear";

describe("classifier rules", () => {
  it("publishes strong kids' products, including plurals", () => {
    expect(classifyKidProduct("Michley children's pajamas")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("bicycle helmets for a small head")?.kidReason).toBe("keyword:helmet");
    expect(classifyKidProduct("Yamazuki youth ATVs")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("fabric dressers with a tip-over hazard")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("Evajoy above-ground pools 48 inches and taller")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("portable hook-on chairs")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("children's portable bed rails")?.kidReason).toBe("keyword:bed rail");
    expect(classifyKidProduct("retractable safety gates")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("children's steel bunk beds")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("reusable water balloons")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("children's tower stools")?.isKidProduct).toBe(true);
    expect(classifyCategory("Mainstays nine-drawer fabric dressers tip-over", "cpsc")).toBe("furniture-tip-over");
    expect(classifyCategory("children's portable bed rails", "cpsc")).toBe("cribs-sleep");
    expect(classifyCategory("portable hook-on chairs", "cpsc")).toBe("feeding");
  });

  it("publishes a faucet only when the notice is about lead", () => {
    expect(classifyKidProduct("Kitchen faucets recalled for dangerous lead exposure")?.kidReason).toBe(
      "keyword:faucet+lead",
    );
    expect(classifyKidProduct("Kitchen faucet poses a risk to children")?.isKidProduct).toBe("review");
    expect(classifyKidProduct("Kitchen faucet sold at a hardware store")).toBeNull();
  });

  it("drops non-kid goods and still holds a weak word on its own", () => {
    expect(classifyKidProduct("Kirkland Signature Prosecco bottles")).toBeNull();
    expect(classifyKidProduct("Agio Menlo woven patio swings with a swing seat")).toBeNull();
    expect(classifyKidProduct("carrier bearings for a Polaris RZR")).toBeNull();
    expect(classifyKidProduct("Sondiko butane torches")).toBeNull();
    expect(classifyKidProduct("cigarette lighters missing a child safety feature")).toBeNull();
    expect(classifyKidProduct("80% vinegar and a risk to children")).toBeNull();
    expect(classifyKidProduct("Woolite delicates detergent in bottles")).toBeNull();
    expect(classifyKidProduct("Arctic Zone Titan coolers")).toBeNull();
    expect(classifyKidProduct("portable fuel containers and children nearby")).toBeNull();
    expect(classifyKidProduct("Ozark Trail water bottles")).toBeNull();
    expect(classifyKidProduct("Garden tools and children nearby")?.isKidProduct).toBe("review");
    expect(classifyKidProduct("Child-resistant lighter, 50,000 units")).toBeNull();
    expect(classifyKidProduct("Child-resistant toy boxes for toddlers")?.isKidProduct).toBe(true);
  });

  it("skips adult bed rails and adult bicycle helmets", () => {
    expect(
      classifyKidProduct(
        "Medical King Recalls About 222,000 Adult Portable Bed Rails Due to Serious Entrapment Hazard",
      ),
    ).toBeNull();
    expect(
      classifyKidProduct("Aisstxoer Adult Bicycle Helmets Recalled Due to Risk of Serious Injury"),
    ).toBeNull();
    expect(classifyKidProduct("Adult portable bed rails are not for infants")).toBeNull();
    expect(classifyKidProduct("toddler bed rails")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("children's bicycle helmets")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("youth helmets")?.isKidProduct).toBe(true);
    expect(classifyKidProduct("use only with adult supervision for a toddler bed rail")?.isKidProduct).toBe(true);
  });

  it("keeps a water-balloon toy that is only shaped like a water bottle", () => {
    const text = "Primark water balloon pumps shaped like a water bottle";
    expect(classifyKidProduct(text)?.isKidProduct).toBe(true);
    expect(classifyCategory(text, "cpsc")).toBe("toys");
  });

  it("classifies a mashed title from the product field", () => {
    const torches = {
      id: "cpsc-25236",
      title: huffyTitle,
      description: "This recall involves Sondiko butane torches.",
      productText: "Sondiko Butane Torches",
    };
    expect(isCombinedRecallTitle(torches)).toBe(true);
    expect(classifyRecall(torches)).toBeNull();

    const pajamas = {
      title: coolerTitle,
      description: "This recall involves kids' jogger pajama sets.",
      productText: "Girls' Sleepshirt and Kids' Unisex Jogger Pajama Sets",
    };
    expect(isCombinedRecallTitle(pajamas)).toBe(true);
    expect(classifyRecall(pajamas)?.isKidProduct).toBe(true);

    const stroller = {
      title: "AliExpress Recalls Convertible Strollers Due to Fall Hazard",
      description: "This recall involves a stroller that converts into an infant carrier.",
      productText: "4-in-1 Baby Safety Cart Carriage",
    };
    expect(isCombinedRecallTitle(stroller)).toBe(false);
    expect(classifyRecall(stroller)?.isKidProduct).toBe(true);
  });
});

describe("classification overrides", () => {
  it("gives every override a one-line reason and forces that decision", () => {
    const database = loadDatabase();
    expect(overrides.include.length).toBeGreaterThan(0);
    for (const entry of [...overrides.include, ...overrides.exclude]) {
      expect(entry.id).toMatch(/^cpsc-\d+$/);
      expect(entry.reason.trim().length).toBeGreaterThan(10);
      expect(entry.reason).not.toMatch(/\n/);
    }
    for (const entry of overrides.include) {
      const record = database.records.find((item) => item.id === entry.id);
      expect(record?.isKidProduct, entry.id).toBe(true);
      expect(record?.kidReason).toBe("override:include");
      const again = classifyRecall({
        id: entry.id,
        title: "Garden tools and children nearby",
        description: "",
        productText: "",
      });
      expect(again).toEqual({ isKidProduct: true, kidReason: "override:include" });
    }
    for (const entry of overrides.exclude) {
      expect(database.records.some((item) => item.id === entry.id), entry.id).toBe(false);
      expect(
        classifyRecall({
          id: entry.id,
          title: huffyTitle,
          description: "Children's ride-on toy",
          productText: "Huffy children's ride-on",
        }),
      ).toBeNull();
    }
  });
});

describe("published, held, and excluded recalls", () => {
  const database = loadDatabase();
  const published = publishedRecords();

  it("keeps every previously published recall published", () => {
    const ids = new Set(published.map((record) => record.id));
    const missing = publishedBefore.filter((id) => !ids.has(id));
    expect(missing).toEqual([]);
    expect(publishedBefore).toHaveLength(294);
  });

  it("hides held and excluded recalls from pages, the sitemap, and alerts", async () => {
    const held = database.records.filter((record) => record.isKidProduct !== true);
    expect(held.map((record) => record.id).sort()).toEqual(["cpsc-warning-26-770"]);
    const urls = new Set(sitemap().map((item) => item.url));
    for (const record of held) {
      expect(published.some((item) => item.id === record.id)).toBe(false);
      expect(getRecall(record.id)).toBeUndefined();
      expect(urls.has(`https://kidrecall.com/recall/${record.id}`)).toBe(false);
      expect(
        recallMatches(record, { followKind: "keyword", followKey: "dresser", followValue: "dresser" }),
      ).toBe(false);
    }

    const excluded = ["cpsc-25236", "cpsc-26068", "cpsc-26485", "cpsc-25189", "cpsc-25150"];
    for (const id of excluded) {
      expect(database.records.some((record) => record.id === id)).toBe(false);
      expect(getRecall(id)).toBeUndefined();
      expect(urls.has(`https://kidrecall.com/recall/${id}`)).toBe(false);
    }

    const dresser = getRecall("cpsc-26726");
    expect(dresser?.isKidProduct).toBe(true);
    expect(dresser?.category).toBe("furniture-tip-over");
    expect(urls.has("https://kidrecall.com/recall/cpsc-26726")).toBe(true);
    expect(urls.has("https://kidrecall.com/category/furniture-tip-over")).toBe(true);

    const sample = published.find((record) => record.category === "toys");
    expect(sample).toBeTruthy();
    const hidden: RecallRecord = { ...structuredClone(sample!), id: "cpsc-held-example", isKidProduct: "review", backfill: false };
    expect(recallMatches(hidden, { followKind: "category", followKey: hidden.category, followValue: hidden.category })).toBe(false);
    expect(getRecall(hidden.id)).toBeUndefined();

    const store = createMemoryStore();
    const sent: Array<{ text: string }> = [];
    const deps = {
      store,
      mailer: { async send(message: { text: string }) { sent.push(message); } },
      now: new Date("2026-10-16T14:00:00.000Z"),
      secret: "test-token-secret-must-be-32chars!!",
      siteUrl: "https://kidrecall.com",
      postalAddress: "PO Box 1, Example City",
      recalls: [] as RecallRecord[],
    };
    const requested = await requestAlert(
      { email: "parent@example.com", adult: true, disclaimer: true, categories: [sample!.category], items: [] },
      "203.0.113.40",
      deps,
    );
    expect(requested.code).toBe("accepted");
    const token = decodeURIComponent(sent[0].text.match(/token=([^\s]+)/)?.[1] ?? "");
    expect((await confirmAlert(token, "203.0.113.40", deps)).code).toBe("confirmed");
    const historical = { ...sample!, id: "historical-baseline", backfill: true };
    await runAlertJob({ ...deps, recalls: [historical] });
    const fresh = { ...structuredClone(sample!), id: "fresh-published", backfill: false, recallDate: "2026-10-01" };
    const result = await runAlertJob({ ...deps, recalls: [historical, fresh, hidden] });
    expect(result.digests).toBe(1);
    const digest = sent.map((message) => message.text).join("\n");
    expect(digest).toContain("/recall/fresh-published");
    expect(digest).not.toContain("cpsc-held-example");
    expect(digest).not.toContain("cpsc-25236");
  });
});
