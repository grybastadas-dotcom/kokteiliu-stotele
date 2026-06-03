# Naudojam Python su Debian (kad galetume idiegti Chrome)
FROM python:3.11-slim

# Įdiegiam sistemines priklausomybes ir Chromium
RUN apt-get update && apt-get install -y \
    chromium \
    chromium-driver \
    fonts-liberation \
    fonts-noto-color-emoji \
    fonts-noto-cjk \
    libnss3 \
    libatk-bridge2.0-0 \
    libgtk-3-0 \
    libxss1 \
    libgconf-2-4 \
    libxtst6 \
    libasound2 \
    && rm -rf /var/lib/apt/lists/*

# Nustatom Chrome kelią
ENV CHROME_PATH=/usr/bin/chromium

# Sukuriam darbinį katalogą
WORKDIR /app

# Kopijuojam projektą
COPY . /app/

# Atidengiam port (Render auto-detects PORT env)
EXPOSE 8090

# Paleidžiam serverį
CMD ["python3", "server.py"]
