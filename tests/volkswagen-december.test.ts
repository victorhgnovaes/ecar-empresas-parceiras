import { describe, expect, it } from "vitest";
import campaign from "@/data/commercial/volkswagen-2026-12.json";
import { vehicles } from "@/data/vehicles";
import { calculateQuote, optionConflict, selectionForVersion } from "@/lib/pricing";
import { commercialReference } from "@/lib/pricing/reference";
import { configurationSummary } from "@/lib/proposal";
import { startingPrice } from "@/lib/catalog";

// Independent transcription of MY 2027!C12:C41 and H12:H41, including n/d.
const expectedRates: Record<string, number | null> = {
  "5URNU4": 2600, "5URNY4": 2600, "5URTU4": 1900, "5UKNU4": 2100, "5UK8U4": 1500,
  R111Q4: 1200, R11AQ4: 1200, BZ3SK3: 1100, BZ33K3: 1100,
  BZ4AK4: 1200, BZ42K3: 1200, BZ43BY: 1300, BZ44BY: 1300, BZ47NY: 1300,
  DF12Q4: 900, DF13K4: 900, DF13B5: 900, DF14B5: 900,
  CH23BY: 1300, CH24BY: 1300, CH29NY: 1300,
  BF3PB5: null, BF32B5: 1100, BF33B5: 1200, BF34N3: 1000, BF3XN3: 1000,
  CL23LZ: 900, CL24LZ: 800, RM14QJ: 400,
};
const volkswagen = vehicles.filter((vehicle) => vehicle.brand === "volkswagen");

describe("Campanha Volkswagen MY2027 de dezembro/2026", () => {
  it("confere as 29 linhas da coluna H, vigência e fonte do anexo", () => {
    expect(Object.fromEntries(campaign.records.map((row) => [row.modelCode, row.faixa2BasisPoints]))).toEqual(expectedRates);
    expect(campaign).toMatchObject({ modelYear: 2027, referenceMonth: "2026-12", validFrom: "2026-12-01", validUntil: "2026-12-31", additionalBasisPoints: 300 });
    expect(campaign.source).toMatchObject({ sheet: "MY 2027", file: "MY'27 dez'26.xlsx" });
    expect(campaign.source.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(campaign.records.every((row) => /^H\d+$/.test(row.cell))).toBe(true);
  });

  it("concilia as 27 versões por modelcode e MY, mantendo a fonte de cada percentual", () => {
    const updated = volkswagen.flatMap((vehicle) => vehicle.versions).filter((version) => version.discount?.referenceMonth === "2026-12");
    expect(updated).toHaveLength(27);
    for (const version of updated) {
      const code = version.commercialCode!.split("-")[0];
      const rate = expectedRates[code];
      expect(version.modelYear).toBe(2027);
      expect(rate).not.toBeUndefined();
      expect(version.discount).toMatchObject({ faixa2BasisPoints: rate, additionalBasisPoints: 300, basisPoints: rate === null ? null : rate + 300 });
      expect(version.discount!.sources).toEqual([{ ...campaign.source, cell: campaign.records.find((row) => row.modelCode === code)!.cell }]);
    }
    expect(volkswagen.flatMap((vehicle) => vehicle.versions).filter((version) => version.modelYear === 2026).every((version) => version.discount?.referenceMonth !== "2026-12")).toBe(true);
    expect(volkswagen.find((vehicle) => vehicle.slug === "taos")!.versions.every((version) => version.modelYear === 2026)).toBe(true);
  });

  it("calcula o desconto completo em centavos para todas as cores e pacotes permitidos", () => {
    for (const vehicle of volkswagen) for (const version of vehicle.versions.filter((v) => v.discount?.referenceMonth === "2026-12" && v.discount.basisPoints !== null)) {
      const base = selectionForVersion(vehicle, version.id, 3);
      for (const color of version.colors!) {
        const required = [...new Set([...version.options!.filter((option) => option.required).map((option) => option.id), ...(color.requiredOptionIds ?? [])])];
        const options = [required, ...version.options!.filter((option) => !option.requiresOptionIds?.length && !option.allowedColorIds?.length && !option.excludedColorIds?.length && !option.excludesOptionIds?.length).map((option) => [...new Set([...required, option.id])])];
        for (const optionIds of options) {
          const selection = { ...base, colorId: color.id, optionIds };
          if (optionIds.some((id) => optionConflict(vehicle, selection, id))) {
            expect(() => calculateQuote(vehicle, selection)).toThrow("Opcional incompatível");
            continue;
          }
          const quote = calculateQuote(vehicle, selection);
          const full = version.priceCents! + color.priceCents + version.options!.filter((option) => optionIds.includes(option.id)).reduce((sum, option) => sum + option.priceCents, 0);
          const percentage = expectedRates[version.commercialCode!.split("-")[0]]! + 300;
          const discount = Math.floor((full * percentage + 5000) / 10000);
          expect(quote).toMatchObject({ publicCents: full, discountCents: discount, unitCents: full - discount, totalCents: (full - discount) * 3, totalSavingsCents: discount * 3, finalAvailable: true });
        }
      }
    }
  });

  it("não transforma n/d em zero nem anuncia os 3% isoladamente", () => {
    const vehicle = volkswagen.find((v) => v.slug === "t-cross")!;
    const version = vehicle.versions.find((v) => v.modelYear === 2027 && v.commercialCode?.startsWith("BF3PB5"))!;
    const selection = selectionForVersion(vehicle, version.id);
    const quote = calculateQuote(vehicle, selection);
    expect(quote).toMatchObject({ finalAvailable: false, basisPoints: null, discountCents: 0 });
    expect(quote.pendingReasons).toContain("Condição comercial não disponível para esta versão");
    expect(startingPrice({ ...vehicle, versions: [version] })).toBeNull();
    expect(configurationSummary(vehicle, selection)).not.toMatch(/Desconto:|Valor final por unidade:/);
    expect(configurationSummary(vehicle, selection)).toContain("Condições comerciais: gostaria de confirmar com você.");
  });

  it("separa a data do preço público da nova condição comercial no resumo e na tela", () => {
    const vehicle = volkswagen.find((v) => v.slug === "polo")!;
    const version = vehicle.versions.find((v) => v.modelYear === 2027)!;
    const reference = commercialReference(vehicle, version);
    expect(reference).toContain("Preço público da versão: dezembro/2026.");
    expect(reference).toContain("Condições comerciais: dezembro/2026.");
    expect(configurationSummary(vehicle, selectionForVersion(vehicle, version.id))).toContain(reference);
  });
});
