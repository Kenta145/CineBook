# Build the interface
FROM node:22-slim AS interface
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# The server, without any build tools
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ backend/
COPY --from=interface /build/dist frontend/dist
RUN useradd --system --no-create-home cinebook
USER cinebook
WORKDIR /app/backend
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s \
  CMD ["python", "-c", "import urllib.request as r; r.urlopen('http://127.0.0.1:8000/api/healthz', timeout=4)"]
# Creates or upgrades the tables first. One process with threads, because the
# login limit is counted in memory.
CMD ["sh", "-c", "python migrate.py && exec gunicorn app:app --bind 0.0.0.0:8000 --worker-class gthread --workers 1 --threads 16 --worker-tmp /dev/shm --no-control-socket --access-logfile /dev/null"]
