FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY pyproject.toml ./
COPY app ./app
RUN pip install --no-cache-dir . && useradd --system cue
USER cue
EXPOSE 8000
# Settings come from the environment (see .env.example); never bake keys into the image.
# No access log: it would print the WebSocket token from the query string; app.main logs instead.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--no-access-log"]
