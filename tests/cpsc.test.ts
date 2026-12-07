import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyKidProduct } from "@/lib/classify";
import { classifyCategory } from "@/lib/category";
import { brandFromCompanyList } from "@/lib/brand";
import { normalizeCpsc, trustedCpscTitle, type CpscRecall } from "@/lib/sources/cpsc";
import { formatLong } from "@/lib/dates";
import { severityFromHazard } from "@/lib/severity";

const samples = JSON.parse(readFileSync("tests/fixtures/cpsc-window.json", "utf8")) as CpscRecall[];

describe("CPSC normalization", () => {
  it("turns the Papablic notice dated 2026-10-15 into October 15, 2026", () => {
    const raw = samples.find((record) => record.RecallNumber === "27027");
    expect(raw).toBeTruthy();
    const recall = normalizeCpsc(raw!);
    expect(recall).toBeTruthy();
    expect(recall!.recallDate).toBe("2026-10-15");
    expect(formatLong(recall!.recallDate)).toBe("October 15, 2026");
    expect(recall!.isKidProduct).toBe(true);
    expect(recall!.severity).toBe("high");
    expect(recall!.category).toBe("cribs-sleep");
    expect(recall!.officialUrl).toMatch(/^https:\/\/(www\.)?cpsc\.gov\//);
    expect(recall!.description).toContain("PAPA03001AI");
  });

  it("keeps a normal CPSC title and a long dresser title with a shorter URL slug", () => {
    const papablic = samples.find((record) => record.RecallNumber === "27027")!;
    expect(trustedCpscTitle(papablic)).toBe(papablic.Title);
    expect(normalizeCpsc(papablic)?.title).toBe(papablic.Title);

    const dresser: CpscRecall = {
      RecallNumber: "25292",
      RecallDate: "2025-01-16T00:00:00",
      Title:
        "Areson Recalls Rolanstar 6-Drawer Dressers Due to Risk of Serious Injury or Death from Tip-Over and Entrapment Hazards; Multiple Violations of Federal Regulations for Clothing Storage Units; Sold Exclusively on Amazon.com",
      URL: "https://www.cpsc.gov/Recalls/2025/Areson-Recalls-Rolanstar-6-Drawer-Dressers-Due-to-Risk-of-Serious-Injury-or-Death-from-Tip-Over-and-Entrapment-Hazards",
      Description: "This recall involves Rolanstar 6-drawer dressers.",
      Products: [{ Name: "Rolanstar 6-Drawer Dressers", Type: "Dressers" }],
      Manufacturers: [{ Name: "Fujian Ming Jin Household Technology Limited, of China" }],
    };
    expect(trustedCpscTitle(dresser)).toBe(dresser.Title);
    expect(normalizeCpsc(dresser)?.title).toBe(dresser.Title);

    const ampersand: CpscRecall = {
      RecallNumber: "25215",
      RecallDate: "2025-01-09T00:00:00",
      Title: "Fisher-Price Recalls Brunch & Go Stroller Toys Due to Choking Hazard",
      URL: "https://www.cpsc.gov/Recalls/2025/Fisher-Price-Recalls-Brunch-Go-Stroller-Toys-Due-to-Choking-Hazard",
      Description: "This recall involves Fisher-Price Brunch & Go stroller toys.",
      Products: [{ Name: "Brunch & Go Stroller Toys" }],
    };
    expect(trustedCpscTitle(ampersand)).toBe(ampersand.Title);

    const superscript: CpscRecall = {
      RecallNumber: "25044",
      RecallDate: "2024-11-14T00:00:00",
      Title: "Stokke Recalls YOYO³ Strollers Due to Injury Hazard",
      URL: "https://www.cpsc.gov/Recalls/2024/Stokke-Recalls-YOYO3-Strollers-Due-to-Injury-Hazard",
      Description: "This recall involves YOYO strollers.",
      Products: [{ Name: "YOYO³ strollers" }],
    };
    expect(trustedCpscTitle(superscript)).toBe(superscript.Title);
  });

  it("replaces pasted-on CPSC titles using the official URL slug", () => {
    const criblike: CpscRecall = {
      RecallNumber: "26069",
      RecallDate: "2026-01-15T00:00:00",
      Title:
        "F&F Fine Wines Recalls Kirkland Signature Valdobbiadene Prosecco Entrapment or Suffocation; Violates Mandatory Standards for Mattresses; Sold on Amazon by Mengna Criblike Mattresses Recalled Due to Risk of Serious Injury or Death from Entrapment",
      URL: "https://www.cpsc.gov/Recalls/2026/Criblike-Mattresses-Recalled-Due-to-Risk-of-Serious-Injury-or-Death-from-Entrapment-or-Suffocation-Violates-Mandatory-Standards-for-Mattresses-Sold-on-Amazon-by-Mengna",
      Description: "This recall involves Criblike aftermarket crib mattresses.",
      Products: [{ Name: "Criblike aftermarket play yard and non-full sized crib mattresses" }],
      Distributors: [{ Name: "Zhujisibeixuxinxizixunfuwubu dba Mengna, of China" }],
    };
    const criblikeTitle = trustedCpscTitle(criblike);
    expect(criblikeTitle.startsWith("Criblike Mattresses Recalled")).toBe(true);
    expect(criblikeTitle).toContain("Suffocation");
    expect(criblikeTitle).not.toMatch(/Prosecco/);
    const criblikeRecall = normalizeCpsc(criblike);
    expect(criblikeRecall?.title).toBe(criblikeTitle);
    expect(criblikeRecall?.displayBrand).toBe("Mengna, of China");

    const sondiko: CpscRecall = {
      RecallNumber: "25236",
      RecallDate: "2025-01-09T00:00:00",
      Title:
        "Huffy Recalls Children's Ride-On Tonka Dump Trucks Due to Fire and Burn Hazards Sondiko Butane Torches Recalled Due to Risk of Serious Injury or Death from Burn and Fire Hazards; Violation of Federal Regulations for Multipurpose Lighters; Sold on Amazon by Sondikodirt",
      URL: "https://www.cpsc.gov/Recalls/2025/Sondiko-Butane-Torches-Recalled-Due-to-Risk-of-Serious-Injury-or-Death-from-Burn-and-Fire-Hazards-Violation-of-Federal-Regulations-for-Multipurpose-Lighters-Sold-on-Amazon-by-Sondikodirt",
      Description: "This recall involves Sondiko butane torches.",
      Products: [{ Name: "Sondiko Butane Torches" }],
      Manufacturers: [{ Name: "Wenzhou Wansheng Smoking Accessories Co. Ltd., of China" }],
    };
    const sondikoTitle = trustedCpscTitle(sondiko);
    expect(sondikoTitle.startsWith("Sondiko Butane Torches Recalled")).toBe(true);
    expect(sondikoTitle).not.toMatch(/Huffy/);
    expect(brandFromCompanyList(["Wenzhou Wansheng Smoking Accessories Co. Ltd., of China"], sondikoTitle)).not.toMatch(/Huffy/);
    expect(normalizeCpsc(sondiko)).toBeNull();

    const lounger: CpscRecall = {
      RecallNumber: "26569",
      RecallDate: "2026-04-02T00:00:00",
      Title:
        "Joolz Recalls Aer2 Car Seat Adapters for Strollers Due to Risk of Serious Injury or Death from Suffocation and Fall Hazards; Violates Mandatory Standard for Infant Sleep Products",
      URL: "https://www.cpsc.gov/Recalls/2026/CooCooBaby-Baby-Loungers-Recalled-Due-to-Risk-of-Serious-Injury-or-Death-from-Suffocation-and-Fall-Hazards-Violates-Mandatory-Standard-for-Infant-Sleep-Products",
      Description: "This recall involves CooCooBaby Baby Loungers.",
      Products: [{ Name: "CooCooBaby Baby Loungers" }],
      Distributors: [{ Name: "CooCooBaby, of China" }],
    };
    const loungerRecall = normalizeCpsc(lounger);
    expect(loungerRecall?.title).toMatch(/^CooCooBaby Baby Loungers Recalled/);
    expect(loungerRecall?.title).not.toMatch(/Joolz/);
    expect(loungerRecall?.displayBrand).toBe("CooCooBaby, of China");

    const pools: CpscRecall = {
      RecallNumber: "26227",
      RecallDate: "2026-02-12T00:00:00",
      Title:
        "Hobby Lobby Recalls Giraffe and Llama Plush Toys with Clips Due to Drowning Hazard; Manufactured by Starmatrix Group Drowning Hazard; Manufactured by Starmatrix Group",
      URL: "https://www.cpsc.gov/Recalls/2026/Sunneday-and-Blue-Bay-Above-Ground-Pools-48-Inches-and-Taller-Recalled-Due-to-Drowning-Hazard-Manufactured-by-Starmatrix-Group",
      Description: "This recall involves Sunneday and Blue Bay above-ground pools 48 inches and taller.",
      Products: [{ Name: "Sunneday and Blue Bay brand 48-inch and taller above-ground pools" }],
      Manufacturers: [{ Name: "Starmatrix Group Inc., of China" }],
    };
    const poolRecall = normalizeCpsc(pools);
    expect(poolRecall?.title).toMatch(/^Sunneday and Blue Bay Above Ground Pools/);
    expect(poolRecall?.title).not.toMatch(/Hobby Lobby/);
    expect(poolRecall?.displayBrand).toMatch(/Starmatrix/);
  });

  it("keeps a baby bath seat and drops a laminator that is not a kids' product", () => {
    const bath = normalizeCpsc(samples.find((record) => record.RecallNumber === "27018")!);
    const laminator = normalizeCpsc(samples.find((record) => record.RecallNumber === "27024")!);
    expect(bath?.isKidProduct).toBe(true);
    expect(bath?.category).toBe("other");
    expect(laminator).toBeNull();
  });
});

describe("kid classification", () => {
  it("skips child-resistant products unless they are also a kids' product", () => {
    expect(classifyKidProduct("Child-resistant lighter, 50,000 units")).toBeNull();
    expect(classifyKidProduct("Child-resistant toy boxes for toddlers")?.isKidProduct).toBe(true);
  });

  it("holds weak words for review and publishes a clear crib hit", () => {
    expect(classifyKidProduct("Garden tools and children nearby")?.isKidProduct).toBe("review");
    expect(classifyKidProduct("Fuel containers and children nearby")).toBeNull();
    expect(classifyKidProduct("Wooden crib slats failed")?.isKidProduct).toBe(true);
  });

  it("does not mark a label-only hazard as high", () => {
    expect(severityFromHazard("The carton text is incomplete.", "cpsc")).toBe("medium");
    expect(severityFromHazard("Risk of serious injury from a fall.", "cpsc")).toBe("high");
  });

  it("files car seats, strollers, and teethers in the matching category", () => {
    expect(classifyCategory("infant car seat", "cpsc")).toBe("car-seats");
    expect(classifyCategory("umbrella stroller", "cpsc")).toBe("strollers");
    expect(classifyCategory("silicone teether", "cpsc")).toBe("feeding");
    expect(classifyCategory("any child seat", "nhtsa")).toBe("car-seats");
  });
});
