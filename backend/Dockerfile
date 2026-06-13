# --- Stage 1: Build & Dependency Generation ---
FROM python:3.11-slim AS builder

WORKDIR /app

# Install system dependencies if your Python packages require compilation
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies into a virtual environment to copy over easily
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt .
RUN pip install -r requirements.txt

# --- Stage 2: Final Lean Runtime ---
FROM python:3.11-slim AS runner

WORKDIR /app

# Copy the virtual environment from the builder stage
COPY --from=builder /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Create a non-privileged system user for security hardening
RUN useradd --create-home appuser && chown -R appuser:appuser /app
USER appuser

# Copy application source code
COPY --chown=appuser:appuser . .

EXPOSE 5000

# Run Uvicorn — engine is the package containing main.py
CMD ["uvicorn", "engine.main:app", "--host", "0.0.0.0", "--port", "5000", "--reload"]