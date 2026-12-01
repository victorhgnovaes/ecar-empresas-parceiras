"""Apply the public VW configurator snapshot verified on 2026-12-01.

The snapshot uses the model price, excluding the default paint and equipment.
An option explicitly included in the official model key is charged only once.
Legacy modelcodes/MYs unavailable from the manufacturer retain their sources.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = ROOT / "src/data/commercial/volkswagen-public-prices-2026-12.json"
CATALOG = ROOT / "src/data/generated/volkswagen.json"


def apply_public_prices(catalog, snapshot):
    records = {(record["modelYear"], record["modelCode"]): record for record in snapshot["records"]}
    if len(records) != len(snapshot["records"]):
        raise ValueError("Duplicate public price key")
    report = {"verifiedVersions": 0, "changedBasePrices": [], "changedExtras": []}
    for vehicle in catalog:
        for version in vehicle["versions"]:
            key = (version.get("modelYear"), version.get("commercialCode", "").split("-")[0])
            record = records.get(key)
            if record is None:
                continue
            price = record["priceCents"]
            if not isinstance(price, int) or price <= 0:
                raise ValueError("Invalid official price: " + str(key))
            if record["officialModelKey"].split("$")[0] != key[1]:
                raise ValueError("Official modelcode mismatch")
            source = {"file": "Configurador oficial Volkswagen", "url": record["apiUrl"],
                      "lastVerifiedAt": snapshot["verifiedAt"], "sha256": record["sha256"],
                      "cell": snapshot["priceField"]}
            if version["priceCents"] != price:
                report["changedBasePrices"].append({"code": version["commercialCode"], "modelYear": key[0],
                                                   "before": version["priceCents"], "after": price})
            version.update(priceCents=price, priceStatus="VALIDADO", priceReferenceMonth=snapshot["referenceMonth"],
                           priceSources=[source])
            version["issues"] = [issue for issue in version.get("issues", [])
                                 if not issue.startswith("Preço público divergente")]
            for kind in ("colors", "options"):
                by_code = {item["code"]: item for item in record[kind]}
                for item in version[kind]:
                    official = by_code.get(item.get("code"))
                    if official is None:
                        continue
                    if official["priceCents"] != item["priceCents"]:
                        report["changedExtras"].append({"code": version["commercialCode"], "modelYear": key[0],
                                                       "item": item["code"], "before": item["priceCents"],
                                                       "after": official["priceCents"]})
                    field = "vehicleConfiguration.modelKey" if official.get("includedInModel") else (
                        f"vehicleCatalogue.features[code={official['featureCode']}].prices[type=price,currency=BRL].price")
                    item.update(priceCents=official["priceCents"], sources=[{**source, "cell": field}])
                    # The legacy aggregate arrays hold separate objects with the same IDs.
                    for aggregate in vehicle[kind]:
                        if aggregate["id"] == item["id"]:
                            aggregate.update(priceCents=item["priceCents"], sources=item["sources"])
            report["verifiedVersions"] += 1
    return report


def main():
    snapshot = json.loads(SNAPSHOT.read_text(encoding="utf8"))
    catalog = json.loads(CATALOG.read_text(encoding="utf8"))
    report = apply_public_prices(catalog, snapshot)
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    coverage_path = ROOT / "src/data/generated/coverage.json"
    coverage = json.loads(coverage_path.read_text(encoding="utf8"))
    coverage["volkswagen"]["publicPriceValidated"] = sum(
        version["priceStatus"] == "VALIDADO" for vehicle in catalog for version in vehicle["versions"])
    coverage_path.write_text(json.dumps(coverage, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
