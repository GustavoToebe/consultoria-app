"""Fotos fictícias dos testes de HEIC (app/e2e/fotos-ficticias/): blocos de cor, nenhuma pessoa.

Cada foto, depois de girada pela orientação dela, mostra a metade de cima laranja e a de baixo azul, e leva EXIF com uma
posição de GPS inventada (para o teste conferir que nada disso sai do aparelho). Rodar da raiz do repositório:

    pip install pillow==13.0.0 pillow-heif==1.9.0
    python scripts/fotos/gerar-fotos-ficticias.py

O pillow-heif grava a orientação 6 do EXIF como `irot` na HEIC (como o iPhone e a Samsung). `dez-bits.heic` imita as
fotos HDR da Samsung (10 bits por canal).
"""
from pathlib import Path

import struct

import pillow_heif
from PIL import Image

pillow_heif.register_heif_opener()
DESTINO = Path(__file__).resolve().parents[2] / 'app' / 'e2e' / 'fotos-ficticias'
LARANJA, AZUL = (255, 128, 0), (0, 64, 255)


def em_pe(largura: int, altura: int) -> Image.Image:
    img = Image.new('RGB', (largura, altura), AZUL)
    img.paste(LARANJA, (0, 0, largura, altura // 2))
    return img


def exif_com_gps(orientacao: int) -> bytes:
    exif = Image.Exif()
    exif[0x0112] = orientacao
    exif[0x8825] = {1: 'S', 2: (25.0, 30.0, 0.0), 3: 'W', 4: (54.0, 35.0, 0.0)}
    return exif.tobytes()


def girada(largura: int, altura: int) -> Image.Image:
    # Gravada deitada; a orientação 6 (girar 90° no sentido horário) a põe em pé.
    return em_pe(largura, altura).rotate(90, expand=True)


DESTINO.mkdir(parents=True, exist_ok=True)
girada(300, 400).save(DESTINO / 'girada-com-gps.heic', exif=exif_com_gps(6), quality=80)
girada(3000, 4000).save(DESTINO / 'grande-girada-com-gps.heic', exif=exif_com_gps(6), quality=50)
girada(3000, 4000).save(DESTINO / 'grande-girada-com-gps.jpg', exif=exif_com_gps(6), quality=70)
em_pe(6000, 9000).save(DESTINO / 'acima-de-50-megapixels.heic', quality=30)
# 10 bits por canal (o pillow-heif recebe 16 bits e grava 10).
laranja16, azul16 = struct.pack('<3H', 65535, 32768, 0), struct.pack('<3H', 0, 16384, 65535)
dez = pillow_heif.from_bytes(mode='RGB;16', size=(300, 400), data=laranja16 * (300 * 200) + azul16 * (300 * 200))
dez.save(DESTINO / 'dez-bits.heic', quality=80)
for arquivo in sorted(DESTINO.iterdir()):
    print(arquivo.name, arquivo.stat().st_size)
