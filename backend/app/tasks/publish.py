"""publish.py — API'den Celery kuyruğuna görev bırakma."""

from __future__ import annotations

import asyncio
from typing import Any, Optional

# Kuyruk kapalıyken istek dakikalarca beklemez: üç kısa deneme, sonra hata.
RETRY_POLICY = {"max_retries": 2, "interval_start": 0, "interval_step": 0.2, "interval_max": 0.5}
PUBLISH_TIMEOUT_S = 8.0


async def enqueue(task: Any, *args: Any, task_id: Optional[str] = None, **kwargs: Any) -> None:
    """
    Görevi kuyruğa bırakır; kuyruk erişilemezse istisna yükselir.

    Yayın engelleyen bir ağ çağrısıdır. Olay döngüsünde doğrudan çağrılırsa Redis kapalıyken bütün
    API o süre boyunca donar; bu yüzden ayrı iş parçacığında ve üst sınırla çalışır.
    """
    await asyncio.wait_for(
        asyncio.to_thread(
            task.apply_async, args=args, kwargs=kwargs, task_id=task_id, retry=True, retry_policy=RETRY_POLICY
        ),
        timeout=PUBLISH_TIMEOUT_S,
    )
