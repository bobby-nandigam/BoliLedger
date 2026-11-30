FROM python:3.11-slim

# ffmpeg lets faster-whisper decode browser webm/opus clips.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .

ENV WHISPER_MODEL=small \
    WHISPER_COMPUTE=int8 \
    OMP_NUM_THREADS=4 \
    HF_HOME=/root/.cache/huggingface

EXPOSE 8000

# Generous start period: the model downloads on first boot, then loads.
HEALTHCHECK --interval=15s --timeout=5s --start-period=180s --retries=12 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/stt/health')" || exit 1

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
