FROM node:22-bookworm-slim AS fonts
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core

FROM node:22-bookworm-slim AS web
WORKDIR /ui
COPY codigo-b-web/frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY codigo-b-web/frontend/ ./
RUN npm run lint && node --experimental-strip-types --test tests/*.test.mjs && npm run build

FROM python:3.11-slim-bookworm AS checkdeps
RUN pip install --no-cache-dir --target=/checkdeps httpx==0.28.1

FROM python:3.11-slim-bookworm AS countries
COPY codigo-b-web/backend/app/country.py /country.py
ADD --checksum=sha256:903c1c7f052b5a42683c5b81190b4017a1f6356de6950fe7ef6218960684792d https://download.db-ip.com/free/dbip-country-lite-2026-12.csv.gz /country.csv.gz
RUN python -B /country.py /country.csv.gz /countries.bin

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 CODIGO_B_RESOURCE_MODE=web
WORKDIR /app/codigo-b-web/backend
COPY codigo-b-web/backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY codigo-b-web/backend/app/ ./app/
COPY --from=fonts /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf ./app/DejaVuSans.ttf
COPY --from=countries /countries.bin ./app/countries.bin
# Docker initializes an empty named volume from this directory on first mount.
RUN install -d -m 0700 -o 10001 -g 10001 /var/lib/codigo-b/private
USER 10001:10001
RUN --mount=type=bind,source=codigo-b-web/backend/tests,target=tests \
    --mount=type=bind,from=checkdeps,source=/checkdeps,target=/checkdeps \
    PYTHONPATH=/checkdeps python -B -m unittest tests/test_native_search.py tests/test_primary_input.py \
    tests/test_accounts.py tests/test_traffic.py tests/test_popular.py \
    tests/test_stats_access.py tests/test_visits.py tests/test_country.py \
    tests/test_native_matrix.py tests/test_result_stack.py tests/test_volume.py tests/test_web_resources.py
RUN python -B -c "from app.resource_routes import font_endpoint; assert len(font_endpoint().body) > 100000"
COPY --from=web /ui/dist/ /app/codigo-b-web/frontend/dist/
COPY --from=fonts /usr/share/doc/fonts-dejavu-core/copyright /app/codigo-b-web/frontend/dist/dejavu-license.txt
EXPOSE 8000
# Unlike /health, generating a small matrix requires the validated, mounted corpus.
HEALTHCHECK --interval=60s --timeout=8s --start-period=25s --retries=3 \
  CMD ["python", "-c", "import urllib.request as u; u.urlopen(u.Request('http://127.0.0.1:8000/api/v1/search/matrix', data=b'{\"position\":50055,\"distance\":3824,\"length\":9}', headers={'Content-Type':'application/json'}),timeout=5)"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--limit-concurrency", "32", "--no-proxy-headers", "--no-access-log"]
