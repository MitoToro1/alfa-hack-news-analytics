from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Optional

from schemas.tools import CompanyProfile, Counterparty


_PRODUCT_FLAGS = {
    "CL_PRODUCT_RKO_MARK": "РКО",
    "CL_PRODUCT_GAR_MARK": "Банковские гарантии",
    "CL_PRODUCT_LOA_MARK": "Кредит",
    "CL_PRODUCT_LEA_MARK": "Лизинг",
    "CL_PRODUCT_DEP_MARK": "Депозит",
    "CL_PRODUCT_ZPP_MARK": "Зарплатный проект",
}

_TRUTHY = {"1", "true", "t", "yes", "y", "да"}


def _is_truthy(value) -> bool:
    if value is None:
        return False
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in _TRUTHY


def _resolve(filename: str) -> Optional[Path]:
    here = Path(__file__).resolve()
    for p in [
        here.parents[2] / filename,
        here.parents[1] / filename,
        here.parents[1] / "mock_data" / filename,
        Path.cwd() / filename,
    ]:
        if p.exists():
            return p
    return None


def _load_companies() -> dict[str, dict]:
    csv_path = _resolve("df_Uid_data_hack.csv")
    if csv_path is not None:
        rows = {}
        with open(csv_path, "r", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                uid = row.get("SYNTHETIC_U")
                if uid:
                    rows[uid] = row
        if rows:
            return rows

    json_path = _resolve("companies.json")
    if json_path is None:
        return {}
    with open(json_path, "r", encoding="utf-8") as f:
        return {item["SYNTHETIC_U"]: item for item in json.load(f) if item.get("SYNTHETIC_U")}


def _load_payments() -> list[dict]:
    csv_path = _resolve("df_Fid_Uid_link_hack.csv")
    if csv_path is not None:
        with open(csv_path, "r", encoding="utf-8-sig") as f:
            return list(csv.DictReader(f))
    json_path = _resolve("payments.json")
    if json_path is None:
        return []
    with open(json_path, "r", encoding="utf-8") as f:
        return json.load(f)


def _build_profile(row: dict) -> CompanyProfile:
    client_id = row["SYNTHETIC_U"]
    products = [label for flag, label in _PRODUCT_FLAGS.items() if _is_truthy(row.get(flag))]
    return CompanyProfile(
        client_id=client_id,
        company_name=row.get("COMPANY_NAME") or f"Компания {client_id}",
        industry=row.get("MAINOKVED_NAME", "Не указано"),
        okved_code=row.get("MAINOKVED_CODE", ""),
        revenue_rub=float(row.get("REVENUE_COMPANY") or 0),
        products=products,
        region=row.get("REGION", ""),
        city=row.get("CITY", ""),
        employees_gradation=row.get("AMOUNT_WORKERS_FNS_GRADATION", ""),
        age_gradation=row.get("COMPANY_AGE_YEARS_GRADATION", ""),
        eco_stage=row.get("ECO_MARK_LABEL", ""),
        client_type=row.get("CL_TYPE", ""),
        fts_flag=_is_truthy(row.get("FTS_FLAG")),
        fts_country=row.get("FTS_COUNTRY_NAME") or None,
        factoring_mark=_is_truthy(row.get("FACTORING_MARK")),
        group_id=row.get("GROUP_ID") or None,
        negative_mark=_is_truthy(row.get("NEGATIVEMARK")),
        loan_portfolio_rub=float(row.get("LOAN_PORTFOLIO_RUB") or 0),
        loan_floating_rate_share=float(row.get("LOAN_FLOATING_RATE_SHARE") or 0),
        deposit_balance_rub=float(row.get("DEPOSIT_BALANCE_RUB") or 0),
        lease_portfolio_rub=float(row.get("LEASE_PORTFOLIO_RUB") or 0),
    )


async def get_company_profile(client_id: str) -> CompanyProfile:
    rows = _load_companies()
    if client_id not in rows:
        raise KeyError(f"Компания {client_id} не найдена")
    return _build_profile(rows[client_id])


async def get_company_products(client_id: str) -> list[str]:
    profile = await get_company_profile(client_id)
    return profile.products


async def get_counterparties(client_id: str, top_n: int = 5) -> list[Counterparty]:
    payments = _load_payments()
    agg: dict[tuple[str, str], dict] = {}
    for p in payments:
        payer = p.get("PAYER")
        beneficiary = p.get("BENEFICIARY")
        amount = float(p.get("PAY_AMT") or 0)
        count = int(p.get("PAY_CNT") or 0)
        if payer == client_id and beneficiary and beneficiary != client_id:
            key = (beneficiary, "outgoing")
            bucket = agg.setdefault(key, {"amount": 0.0, "count": 0})
            bucket["amount"] += amount
            bucket["count"] += count
        if beneficiary == client_id and payer and payer != client_id:
            key = (payer, "incoming")
            bucket = agg.setdefault(key, {"amount": 0.0, "count": 0})
            bucket["amount"] += amount
            bucket["count"] += count

    result = [
        Counterparty(
            counterparty_id=cid,
            direction=direction,
            total_amount_rub=bucket["amount"],
            payments_count=bucket["count"],
        )
        for (cid, direction), bucket in agg.items()
    ]
    result.sort(key=lambda c: c.total_amount_rub, reverse=True)
    return result[:top_n]