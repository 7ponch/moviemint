# For hosts that build from a Dockerfile (Koyeb, Fly.io, Railway, a VPS). Render can use render.yaml instead.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini start.sh ./
COPY alembic ./alembic
COPY app ./app
COPY frontend ./frontend

RUN useradd --create-home moviemint
USER moviemint

ENV PORT=8000 RUN_SCHEDULER=true
EXPOSE 8000
CMD ["sh", "start.sh"]
