import { describe, expect, it } from "vitest";
import snapshot from "@/data/commercial/volkswagen-public-prices-2026-12.json";
import { vehicles } from "@/data/vehicles";
import { calculateQuote, selectionForVersion } from "@/lib/pricing";
import { commercialReference } from "@/lib/pricing/reference";

const volkswagen = vehicles.filter((vehicle) => vehicle.brand === "volkswagen");

describe("Preços públicos Volkswagen conferidos na fonte oficial", () => {
  it("atualiza por modelcode e MY as 47 correspondências, incluindo todos os 28 MY2027", () => {
    expect(snapshot.records).toHaveLength(47);
    expect(snapshot.records.filter((record) => record.modelYear === 2027)).toHaveLength(28);
    const verified = volkswagen.flatMap((vehicle) => vehicle.versions).filter((version) => version.priceReferenceMonth === "2026-12");
    expect(verified).toHaveLength(47);
    for (const version of verified) {
      const record = snapshot.records.find((item) => item.modelCode === version.commercialCode!.split("-")[0] && item.modelYear === version.modelYear)!;
      expect(version.priceCents).toBe(record.priceCents);
      expect(version.priceStatus).toBe("VALIDADO");
      expect(version.priceSources).toEqual([expect.objectContaining({ url: record.apiUrl, sha256: record.sha256, lastVerifiedAt: "2026-12-01" })]);
      expect(new URL(record.apiUrl).hostname).toBe("oneapi.volkswagen.com");
      expect(new URL(record.apiUrl).searchParams.get("modelYear")).toBe(String(version.modelYear));
    }
  });

  it("reproduz Nivus Comfortline e Highline com preço cheio corrigido e desconto de 16%", () => {
    const nivus = volkswagen.find((vehicle) => vehicle.slug === "nivus")!;
    for (const [code, full, final] of [["CH23BY", 14829000, 12456360], ["CH24BY", 15329000, 12876360]] as const) {
      const version = nivus.versions.find((item) => item.modelYear === 2027 && item.commercialCode!.startsWith(code))!;
      const free = version.colors!.find((color) => color.priceCents === 0)!;
      const quote = calculateQuote(nivus, { ...selectionForVersion(nivus, version.id), colorId: free.id });
      expect(quote).toMatchObject({ versionCents: full, publicCents: full, unitCents: final, basisPoints: 1600, finalAvailable: true });
    }
  });

  it("não inclui a pintura padrão paga do fabricante no preço básico", () => {
    const gts = snapshot.records.find((item) => item.modelCode === "CH29NY" && item.modelYear === 2027)!;
    expect(gts).toMatchObject({ priceCents: 19329000, configuredCents: 19439000, colorCents: 110000 });
    const nivus = volkswagen.find((vehicle) => vehicle.slug === "nivus")!;
    expect(nivus.versions.find((version) => version.modelYear === 2027 && version.commercialCode!.startsWith("CH29NY"))!.priceCents).toBe(19329000);
  });

  it("inclui o protetor da Amarok uma única vez e mantém seu preço configurado", () => {
    const amarok = volkswagen.find((vehicle) => vehicle.slug === "amarok")!;
    for (const [code, full] of [["AGDC8A", 37689000], ["AGDD8A", 39989000]] as const) {
      const version = amarok.versions.find((item) => item.commercialCode!.startsWith(code))!;
      const protector = version.options!.find((option) => option.code === "YI3")!;
      expect(protector).toMatchObject({ priceCents: 0, required: true });
      const selection = selectionForVersion(amarok, version.id);
      expect(selection.optionIds).toContain(protector.id);
      expect(calculateQuote(amarok, selection)).toMatchObject({ versionCents: full, publicCents: full, optionsCents: 0 });
      expect(() => calculateQuote(amarok, { ...selection, optionIds: [] })).toThrow("obrigatório");
    }
  });

  it("corrige as pinturas confirmadas e sincroniza os arrays agregados", () => {
    const polo = volkswagen.find((vehicle) => vehicle.slug === "polo")!;
    const sense = polo.versions.find((version) => version.modelYear === 2027 && version.commercialCode!.startsWith("BZ3SK3"))!;
    expect(sense.colors!.every((color) => color.priceCents === 0)).toBe(true);
    for (const vehicle of volkswagen) for (const version of vehicle.versions) {
      for (const color of version.colors!) expect(vehicle.colors.find((item) => item.id === color.id)!.priceCents).toBe(color.priceCents);
      for (const option of version.options!) expect(vehicle.options.find((item) => item.id === option.id)!.priceCents).toBe(option.priceCents);
    }
  });

  it("preserva o preço e a data anteriores dos 15 MY2026 não confirmados, sem aproveitar MY2027", () => {
    expect(snapshot.unverified).toHaveLength(15);
    const polo = volkswagen.find((vehicle) => vehicle.slug === "polo")!;
    const robust = polo.versions.find((version) => version.modelYear === 2026 && version.commercialCode!.startsWith("R11AQ4"))!;
    expect(robust).toMatchObject({ priceCents: 9669000 });
    expect(robust.priceReferenceMonth).toBeUndefined();
    expect(commercialReference(polo, robust)).toContain("Preço público da versão: outubro/2026.");
    expect(robust.discount?.referenceMonth).toBe("2026-10");
    for (const record of snapshot.unverified) {
      const version = volkswagen.flatMap((vehicle) => vehicle.versions).find((item) => item.modelYear === record.modelYear && item.commercialCode!.startsWith(record.modelCode))!;
      expect(version.priceSources).toBeUndefined();
      expect(version.priceReferenceMonth).toBeUndefined();
    }
  });
});
