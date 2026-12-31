"""Router'ların ortak bağımlılıkları."""

from __future__ import annotations

import uuid

from fastapi import HTTPException, Path, status


def valid_anomaly_id(anomaly_id: str = Path(..., description="Anomali UUID")) -> str:
    """
    Bulgu kimliğini doğrular ve kurallı yazımına çevirir.

    Biçimsiz kimlik hiçbir kayda ait olamaz: 404. Eskiden değer olduğu gibi sorguya gidiyor,
    Postgres UUID'ye çeviremediği için uç 500 dönüyordu.
    """
    try:
        return str(uuid.UUID(anomaly_id))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "anomaly_not_found", "message": "Anomali bulunamadı."},
        ) from exc
