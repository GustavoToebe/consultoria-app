#!/bin/sh
# Atende a fila de vídeos, um por vez. O outro lado é posts/FilaDeVideos na API: cada pedido é uma pasta com base.mp4,
# filtro.txt e 0.png, 1.png... (as entradas do filtro, na ordem). O comando é fixo; nada do pedido vira argumento.
set -u
raiz=/videos
mkdir -p "$raiz/fila" "$raiz/fazendo" "$raiz/prontos" "$raiz/falhas"

# O que ficou em "fazendo" derrubou o contêiner na vez anterior: falha, sem tentar de novo sozinho.
for d in "$raiz"/fazendo/*; do
  [ -d "$d" ] || continue
  : > "$raiz/falhas/${d##*/}"
  rm -rf "$d"
done

while :; do
  pedido=$(ls -tr "$raiz/fila" | head -n 1)
  d="$raiz/fazendo/$pedido"
  if [ -z "$pedido" ] || ! mv "$raiz/fila/$pedido" "$d"; then
    # Vídeo pronto (e marca de falha) vale 30 dias.
    find "$raiz/prontos" "$raiz/falhas" -type f -mtime +30 -delete
    sleep 3
    continue
  fi
  set --
  n=0
  while [ -f "$d/$n.png" ]; do
    # Sem "-threads 1" cada PNG abriria um decodificador por CPU do computador, e o teto de processos estoura.
    set -- "$@" -threads 1 -i "$d/$n.png"
    n=$((n + 1))
  done
  if nice -n 19 timeout -s KILL 180 ffmpeg -nostdin -hide_banner -loglevel error -y -filter_complex_threads 1 \
      -threads 2 -i "$d/base.mp4" "$@" -/filter_complex "$d/filtro.txt" -map '[v]' -an \
      -c:v libx264 -preset veryfast -threads 2 -x264-params rc-lookahead=10 \
      -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart "$d/saida.mp4" &&
    mv "$d/saida.mp4" "$raiz/prontos/$pedido.mp4"; then
    echo "pronto: $pedido"
  else
    : > "$raiz/falhas/$pedido"
    echo "falhou: $pedido"
  fi
  rm -rf "$d"
done
