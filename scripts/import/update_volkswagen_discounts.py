"""Apply the approved MY2027 December campaign without replacing public prices.

Read a supplied XLSX with --source to refresh the normalized campaign. Subsequent
catalog imports use the committed campaign, without requiring the private workbook.
"""
import argparse
import hashlib
import json
import re
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
CAMPAIGN = ROOT / "src/data/commercial/volkswagen-2026-12.json"
CATALOG = ROOT / "src/data/generated/volkswagen.json"
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def extract_campaign(path):
    with ZipFile(path) as archive:
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            strings = ["".join(t.text or "" for t in item.findall(".//m:t", NS))
                       for item in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        sheet = next(s for s in workbook.find("m:sheets", NS) if s.get("name") == "MY 2027")
        rel_id = sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
        relationships = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        target = next(r.get("Target") for r in relationships if r.get("Id") == rel_id)
        sheet_path = target.lstrip("/") if target.startswith("/") else "xl/" + target
        rows = []
        for row in ET.fromstring(archive.read(sheet_path)).findall("m:sheetData/m:row", NS):
            cells = {}
            for cell in row:
                cached = cell.find("m:v", NS)
                value = cached.text if cached is not None else "".join(t.text or "" for t in cell.findall(".//m:t", NS))
                if cell.get("t") == "s":
                    value = strings[int(value)]
                cells[re.sub(r"\d", "", cell.get("r"))] = value
            rows.append((row.get("r"), cells))
    by_row = dict(rows)
    if by_row["8"].get("H") != "Faixa II":
        raise ValueError("Expected FAIXA II in column H")
    if "01/12/2026" not in by_row["5"].get("B", "") or "31/12/2026" not in by_row["5"].get("B", ""):
        raise ValueError("Unexpected campaign validity")
    records = []
    seen = set()
    for row, cells in rows:
        code = cells.get("C", "").strip()
        if not re.fullmatch(r"[A-Z0-9]{6}", code):
            continue
        if code in seen:
            raise ValueError("Duplicate modelcode: " + code)
        seen.add(code)
        raw = cells.get("H", "").strip()
        if raw.lower() == "n/d":
            rate = None
        else:
            exact = Decimal(raw) * 10000
            rate = int(exact.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            if abs(exact - rate) > Decimal("0.00001") or not 0 <= rate <= 9700:
                raise ValueError("Invalid FAIXA II: " + code)
        records.append({"modelCode": code, "name": cells["B"].strip(),
                        "faixa2BasisPoints": rate, "cell": "H" + row})
    if len(records) != 29:
        raise ValueError(f"Expected 29 December modelcodes, found {len(records)}")
    return {"modelYear": 2027, "referenceMonth": "2026-12", "validFrom": "2026-12-01",
            "validUntil": "2026-12-31", "additionalBasisPoints": 300,
            "source": {"file": "MY'27 dez'26.xlsx", "sheet": "MY 2027",
                       "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                       "effectiveDate": "2026-12-01", "lastVerifiedAt": "2026-12-01"},
            "records": records}


def apply_campaign(catalog, campaign):
    records = {record["modelCode"]: record for record in campaign["records"]}
    matched = set()
    count = 0
    for vehicle in catalog:
        for version in vehicle["versions"]:
            code = version.get("commercialCode", "").split("-")[0]
            if version.get("modelYear") != campaign["modelYear"] or code not in records:
                continue
            record = records[code]
            matched.add(code)
            count += 1
            rate = record["faixa2BasisPoints"]
            previous = version["discount"]
            version["discount"] = {
                "id": previous["id"], "label": "Faixa II indisponível" if rate is None else "Faixa II + 3 p.p.",
                "basisPoints": None if rate is None else rate + campaign["additionalBasisPoints"],
                "faixa2BasisPoints": rate, "additionalBasisPoints": campaign["additionalBasisPoints"],
                "appliesTo": previous["appliesTo"], "source": "volkswagen",
                "status": "PENDENTE_VALIDACAO" if rate is None else "VALIDADO",
                "referenceMonth": campaign["referenceMonth"], "validUntil": campaign["validUntil"],
                "sources": [{**campaign["source"], "cell": record["cell"]}],
            }
            # Superseded discount issues must not describe the new campaign.
            version["issues"] = [issue for issue in version.get("issues", []) if not issue.startswith("Faixa II")]
            if rate is None:
                version["issues"].append("Faixa II não disponível na tabela de dezembro/2026 (n/d)")
    return {"updatedVersions": count,
            "notInCatalog": [record["modelCode"] for record in campaign["records"] if record["modelCode"] not in matched]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path)
    args = parser.parse_args()
    if args.source:
        write_json(CAMPAIGN, extract_campaign(args.source))
    campaign = json.loads(CAMPAIGN.read_text(encoding="utf-8"))
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    report = apply_campaign(catalog, campaign)
    write_json(CATALOG, catalog)
    coverage_path = ROOT / "src/data/generated/coverage.json"
    coverage = json.loads(coverage_path.read_text(encoding="utf-8"))
    coverage["volkswagen"]["discountValidated"] = sum(
        version["discount"]["status"] == "VALIDADO"
        for vehicle in catalog for version in vehicle["versions"]
    )
    write_json(coverage_path, coverage)
    print(json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
