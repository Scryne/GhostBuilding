# GhostBuilding backend: aynı imaj API, Celery işçisi ve beat olarak koşar (komut compose'da).

FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# upgrade: taban imaj güvenlik yamalarının gerisinde kalabiliyor (2026-11-09 Trivy: zlib1g); paketler imaj
# kurulurken yamalanır. Derleyici yok: bütün bağımlılıklar hazır tekerlek (wheel) olarak gelir.
RUN apt-get update && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends libglib2.0-0 libgl1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt

COPY . .

# Kök olmayan kullanıcı. /app/data'nın sahibi burada verilir ki üstüne bağlanan adlandırılmış hacim de onu alsın.
RUN useradd --system --uid 1001 --home-dir /app ghost && mkdir -p /app/data /tmp/metrics && chown -R ghost /app/data /tmp/metrics
USER ghost

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
