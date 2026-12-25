FROM python:3.15.3-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src

WORKDIR /app

RUN pip install --no-cache-dir uv==0.13.17

COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev

COPY src ./src

EXPOSE 8000
CMD ["uv", "run", "--no-sync", "uvicorn", "main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
