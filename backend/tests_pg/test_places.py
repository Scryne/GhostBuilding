"""Gizemli yer oyları: tek oy, değiştirme, geri alma, bilinmeyen yer, yarış."""

from __future__ import annotations

import asyncio

from httpx import AsyncClient

from app.routers.places import place_ids
from tests_pg.test_postgres import add_user

PLACE = "poveglia"
URL = f"/api/v1/places/{PLACE}"


async def test_oy_ver_degistir_geri_al(client: AsyncClient) -> None:
    _, a = await add_user("yer_a")
    _, b = await add_user("yer_b")
    r = await client.put(f"{URL}/vote", json={"vote": "MYSTERY"}, headers=a)
    assert r.status_code == 200, r.text
    assert r.json() == {"place_id": PLACE, "explained": 0, "mystery": 1, "my_vote": "MYSTERY"}
    await client.put(f"{URL}/vote", json={"vote": "MYSTERY"}, headers=b)
    r = await client.put(f"{URL}/vote", json={"vote": "EXPLAINED"}, headers=a)
    assert (r.json()["explained"], r.json()["mystery"]) == (1, 1)

    public = (await client.get(f"{URL}/votes")).json()
    assert public == {"place_id": PLACE, "explained": 1, "mystery": 1, "my_vote": None}

    r = await client.delete(f"{URL}/vote", headers=a)
    assert r.json() == {"place_id": PLACE, "explained": 0, "mystery": 1, "my_vote": None}


async def test_girissiz_oy_ve_bilinmeyen_yer_reddedilir(client: AsyncClient) -> None:
    _, a = await add_user("yer_c")
    assert (await client.put(f"{URL}/vote", json={"vote": "MYSTERY"})).status_code == 401
    assert (await client.put("/api/v1/places/yok-boyle-yer/vote", json={"vote": "MYSTERY"}, headers=a)).status_code == 404
    assert (await client.get("/api/v1/places/yok-boyle-yer/votes")).status_code == 404
    assert (await client.put(f"{URL}/vote", json={"vote": "BELKI"}, headers=a)).status_code == 422


async def test_ayni_anda_gelen_oylar_tek_kayit_olur(client: AsyncClient) -> None:
    _, a = await add_user("yer_d")
    votes = ["MYSTERY", "EXPLAINED"] * 4
    answers = await asyncio.gather(*(client.put(f"{URL}/vote", json={"vote": v}, headers=a) for v in votes))
    assert {r.status_code for r in answers} == {200}
    total = (await client.get(f"{URL}/votes")).json()
    assert total["explained"] + total["mystery"] == 1


def test_yer_listesi_dolu_ve_bicimli() -> None:
    ids = place_ids()
    assert len(ids) > 1000 and PLACE in ids
    assert all(len(i) <= 120 and i == i.lower() for i in ids)
