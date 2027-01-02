# syntax=docker/dockerfile:1
# API: build com Maven + JDK 25, execução com JRE 25 Alpine e usuário sem privilégio.
# A biblioteca plataforma vem do GitHub Packages: o token de leitura entra como segredo do BuildKit (gh_token), só durante
# o RUN, sem ARG/ENV e sem ir para a imagem.
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src
COPY pom.xml .
# jvm.config abre o javac para o Error Prone; precisa estar presente já no download das dependências.
COPY .mvn .mvn
RUN --mount=type=secret,id=gh_token,required=false \
    set -eu; \
    trap 'rm -f /root/.m2/settings.xml' EXIT; \
    if [ -s /run/secrets/gh_token ]; then \
      mkdir -p /root/.m2; \
      (umask 077; printf '<settings><servers><server><id>github</id><username>GustavoToebe</username><password>%s</password></server></servers></settings>' "$(cat /run/secrets/gh_token)" > /root/.m2/settings.xml); \
    fi; \
    mvn -B -q dependency:go-offline
COPY src src
# Os testes rodam no `mvn verify` da máquina de desenvolvimento (precisam de Docker para o Testcontainers).
RUN --mount=type=secret,id=gh_token,required=false \
    set -eu; \
    trap 'rm -f /root/.m2/settings.xml' EXIT; \
    if [ -s /run/secrets/gh_token ]; then \
      mkdir -p /root/.m2; \
      (umask 077; printf '<settings><servers><server><id>github</id><username>GustavoToebe</username><password>%s</password></server></servers></settings>' "$(cat /run/secrets/gh_token)" > /root/.m2/settings.xml); \
    fi; \
    mvn -B -q package -DskipTests -Djacoco.skip=true

FROM eclipse-temurin:25-jre-alpine
# Pacotes do Alpine atualizados na construção: correção publicada depois da imagem base (ex.: libexpat, 19/10) não
# espera a próxima tag da imagem para passar no Trivy. O cache de camadas da CI (type=gha) reaproveita esta linha
# enquanto o texto dela não muda: o mínimo explícito do libexpat (CVE-2026-117610 e CVE-2026-118370, 03/11) força a
# camada nova; o mesmo vale para o openssl 3.5.10-r0 (CVE-2026-107494 e CVE-2026-124709, QUIC, 02/12). Na próxima correção do Alpine, subir o mínimo aqui.
# A data refaz a camada quando o Trivy acusar o que o apk já corrige (busybox, CVE-2026-124747 e CVE-2026-38754): o texto do
# RUN não muda sozinho e o cache guardaria o pacote antigo. Troque a data, como em app/Dockerfile.
ARG ALPINE_ATUALIZADO_EM=2026-12-22
RUN : "${ALPINE_ATUALIZADO_EM}" && apk upgrade --no-cache && apk add --no-cache 'libexpat>=2.10.0-r0' 'openssl>=3.5.10-r0' fontconfig font-dejavu
# Número fixo: o contêiner de vídeo (video/Dockerfile) usa o mesmo, para os dois gravarem no volume /videos.
RUN addgroup -S -g 10001 treinos && adduser -S -u 10001 treinos -G treinos && install -d -o treinos -g treinos /videos
WORKDIR /app
COPY --from=build /src/target/treinos-api-*.jar app.jar
USER treinos
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-Djava.awt.headless=true -XX:+UseG1GC -XX:+UseCompactObjectHeaders -XX:+ExitOnOutOfMemoryError -XX:MaxRAMPercentage=75"
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
