FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV VIRTUAL_ENV=/opt/venv \
    PATH=/opt/venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=10000

WORKDIR /app
COPY assistant_backend/requirements.txt /tmp/assistant-requirements.txt
RUN python3 -m venv "$VIRTUAL_ENV" \
    && python -m pip install --no-cache-dir -r /tmp/assistant-requirements.txt

COPY assistant_backend/*.py ./assistant_backend/
COPY assistant_backend/chat.html ./assistant_backend/
COPY src/risk-core.js src/supabase-config.js src/assistant.js src/style.css ./src/

USER node
EXPOSE 10000
CMD ["sh", "-c", "exec waitress-serve --listen=0.0.0.0:${PORT} --threads=4 --max-request-body-size=256000 --call assistant_backend.server:create_app"]
