FROM node:22-slim AS web
RUN corepack enable
WORKDIR /w
COPY web/ ./
RUN pnpm install --frozen-lockfile && pnpm build

FROM python:3.13-slim AS python-build
COPY --from=ghcr.io/astral-sh/uv:0.12.20 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY packages/ ./packages/
ENV UV_PYTHON_DOWNLOADS=never
RUN uv sync --frozen --no-default-groups --no-editable

FROM python:3.13-slim
WORKDIR /app
RUN useradd -u 10001 -m app && install -d -o app -g app -m 0700 /data
COPY --from=python-build /app/.venv /app/.venv
COPY --from=web /w/dist /app/static
ENV PATH=/app/.venv/bin:$PATH APP_DATA_DIR=/data PYTHONUNBUFFERED=1 APP_PORT=8000
USER app
VOLUME ["/data"]
EXPOSE 8000
HEALTHCHECK --start-period=15s CMD python -c "import os, urllib.request; urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:' + os.environ['APP_PORT'] + '/api/health', timeout=3)"
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"$APP_PORT\" --workers 1"]
