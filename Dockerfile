# Compilation et tests depuis zéro, sans JDK ni Ant sur la machine hôte.
#   docker build --target jar --output dist .
#   docker build --target captures --output docs/captures .
FROM eclipse-temurin:21-jdk AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends ant libfreetype6 fontconfig fonts-dejavu-core \
      xvfb xauth libxext6 libxrender1 libxtst6 libxi6 \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /src

FROM base AS build
COPY build.xml manifest.mf ./
COPY nbproject nbproject
COPY res res
COPY src src
COPY test test
RUN xvfb-run -a ant -Dtests.headless=false clean test jar

FROM scratch AS jar
COPY --from=build /src/dist/drol-game.jar /

# Joue une vraie partie dans un écran virtuel et capture les écrans du README.
FROM base AS partie
RUN apt-get update \
 && apt-get install -y --no-install-recommends openbox xdotool ffmpeg \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /partie
COPY --from=build /src/dist/drol-game.jar .
COPY tools/captures.sh .
RUN bash captures.sh

FROM scratch AS captures
COPY --from=partie /partie/captures /
