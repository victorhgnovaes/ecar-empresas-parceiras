import { test, expect } from "@playwright/test";
import { vehicles } from "../../src/data/vehicles";

test("Nivus MY2027 mostra os preços oficiais corrigidos, desconto de 16% e proposta consistente", async ({ page }) => {
  const nivus = vehicles.find((vehicle) => vehicle.brand === "volkswagen" && vehicle.slug === "nivus")!;
  await page.goto("/volkswagen/veiculo/nivus");
  await page.getByRole("button", { name: "MY27", exact: true }).click();
  for (const [code, full, final] of [["CH23BY", "R$ 148.290,00", "R$ 124.563,60"], ["CH24BY", "R$ 153.290,00", "R$ 128.763,60"]]) {
    const version = nivus.versions.find((item) => item.modelYear === 2027 && item.commercialCode!.startsWith(code))!;
    await page.locator(`input[name="version"][value="${version.id}"]`).check();
    const color = version.colors!.find((item) => item.priceCents === 0)!;
    await page.locator(`input[name="color"][value="${color.id}"]`).check();
    await expect(page.getByTestId("public-price")).toHaveText(full);
    await expect(page.getByTestId("final-price")).toHaveText(final);
    await expect(page.locator(".commercial-details")).toContainText("Desconto aplicado (16%)");
    await expect(page.locator(".commercial-bottom")).toContainText("Preço público da versão: dezembro/2026");
    const message = new URL((await page.locator(".premium-main-cta").getAttribute("href"))!).searchParams.get("text")!;
    expect(message.replace(/\s/g, " ")).toContain(`Preço público configurado: ${full}`);
    expect(message.replace(/\s/g, " ")).toContain(`Valor final por unidade: ${final}`);
  }
});

test("Amarok inclui o protetor sem duplicar a cobrança; Sense indisponível continua sob consulta", async ({ page }) => {
  const amarok = vehicles.find((vehicle) => vehicle.slug === "amarok")!;
  const highline = amarok.versions.find((version) => version.commercialCode!.startsWith("AGDC8A"))!;
  await page.goto("/volkswagen/veiculo/amarok");
  await page.locator(`input[name="version"][value="${highline.id}"]`).check();
  const protector = highline.options!.find((option) => option.code === "YI3")!;
  await expect(page.locator(`input[name="options"][value="${protector.id}"]`)).toBeChecked();
  await expect(page.getByTestId("public-price")).toHaveText("R$ 376.890,00");
  await page.goto("/volkswagen/veiculo/t-cross");
  await page.getByRole("button", { name: "MY27", exact: true }).click();
  const sense = vehicles.find((vehicle) => vehicle.slug === "t-cross")!.versions.find((version) => version.modelYear === 2027 && version.commercialCode!.startsWith("BF3PB5"))!;
  await page.locator(`input[name="version"][value="${sense.id}"]`).check();
  await expect(page.getByTestId("discount-price")).toHaveText("Sob consulta");
  await expect(page.getByTestId("final-price")).toHaveText("Consulte o Emerson ECAR");
});
