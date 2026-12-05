FROM python:3.10-slim-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git unzip libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/scanner
COPY requirements.txt .
RUN python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple torch==2.8.0+cpu torchvision==0.23.0+cpu \
    && python -m pip install --no-cache-dir -r requirements.txt
RUN git clone https://github.com/georg-wolflein/chesscog.git /opt/chesscog \
    && git -C /opt/chesscog checkout --detach 4e9c22d76c75615d4e9a4cd567679f4caa00dec7
COPY prepare-models.sh .
RUN bash prepare-models.sh /opt/models
COPY --chmod=0644 service.py .

ENV PYTHONPATH=/opt/chesscog CONFIG_DIR=/opt/chesscog/config MODELS_DIR=/opt/models MPLCONFIGDIR=/tmp/matein4-matplotlib
RUN useradd --no-create-home --uid 10001 scanner
USER scanner
EXPOSE 8000
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--timeout", "55", "--threads", "2", "service:application()"]
