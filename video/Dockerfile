# Contêiner de vídeo dos Posts: só o ffmpeg e o laço que atende a fila, um vídeo por vez. Sem rede, sem segredo
# (docker-compose.yml, serviço `video`; docs/planos/posts-materiais-e-estilos.md, parte 6c).
# 3.24: ffmpeg 8.1, o da medição do plano (o filtro vem de arquivo por `-/filter_complex`, do ffmpeg 7 em diante).
FROM alpine:3.24
RUN apk upgrade --no-cache && apk add --no-cache ffmpeg
# O mesmo número do usuário da API (api/Dockerfile): os dois gravam no volume.
RUN addgroup -S -g 10001 treinos && adduser -S -u 10001 treinos -G treinos && install -d -o treinos -g treinos /videos
COPY --chmod=0755 trabalhador.sh /usr/local/bin/trabalhador
USER treinos
ENTRYPOINT ["/usr/local/bin/trabalhador"]
