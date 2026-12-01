import type { Vehicle, VehicleVersion } from "@/types/domain";

function monthLabel(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, number - 1, 1))) + `/${year}`;
}

export function commercialReference(vehicle: Vehicle, version: VehicleVersion) {
  const publicMonth = monthLabel(version.priceReferenceMonth ?? "2026-10");
  const rule = version.discount ?? vehicle.discount;
  const discountMonth = rule.referenceMonth ? monthLabel(rule.referenceMonth) : "a confirmar";
  return `Preço público da versão: ${publicMonth}. Condições comerciais: ${discountMonth}. Confirme pinturas, pacotes, elegibilidade e disponibilidade.`;
}
