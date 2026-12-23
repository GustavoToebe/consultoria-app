"""HEIC fictícia de 50 MP em blocos de 512 px, como as câmeras da Samsung gravam (app/e2e/fotos-ficticias/).

Metade de cima laranja, de baixo azul, gravada deitada (8160 × 6120) com `irot`. A grade passa da foto (8192 × 6144) e a
sobra é preta: se aparecer na borda, o corte está errado. O pillow-heif não grava em blocos, então a grade é feita pela
API em C da libheif que vem com ele. Rodar da raiz do repositório:

    pip install pillow==13.0.0 pillow-heif==1.9.0 numpy
    python scripts/fotos/gerar-heic-em-blocos.py
"""
import ctypes as C
import struct
from pathlib import Path

import numpy as np
import pillow_heif

DESTINO = Path(__file__).resolve().parents[2] / 'app' / 'e2e' / 'fotos-ficticias' / 'cinquenta-megapixels-em-blocos.heic'
LARGURA, ALTURA, BLOCO, COLUNAS, LINHAS = 8160, 6120, 512, 16, 12
RGB, RGB_INTERCALADO, CANAL_INTERCALADO, HEVC = 1, 10, 10, 1

lib = C.CDLL(str(next((Path(pillow_heif.__file__).parent.parent / 'pillow_heif.libs').glob('libheif-*'))))


class Erro(C.Structure):
    _fields_ = [('codigo', C.c_int), ('detalhe', C.c_int), ('mensagem', C.c_char_p)]


def chamar(nome, *args):
    funcao = getattr(lib, nome)
    funcao.restype = Erro
    erro = funcao(*args)
    if erro.codigo:
        raise RuntimeError(f'{nome}: {erro.mensagem}')


lib.heif_context_alloc.restype = C.c_void_p
lib.heif_image_get_plane.restype = C.c_void_p


def bloco(pixels):
    imagem = C.c_void_p()
    chamar('heif_image_create', BLOCO, BLOCO, RGB, RGB_INTERCALADO, C.byref(imagem))
    chamar('heif_image_add_plane', imagem, CANAL_INTERCALADO, BLOCO, BLOCO, 8)
    passo = C.c_int()
    plano = lib.heif_image_get_plane(imagem, CANAL_INTERCALADO, C.byref(passo))
    np.ctypeslib.as_array(C.cast(plano, C.POINTER(C.c_uint8)), (BLOCO, passo.value))[:, :BLOCO * 3] = pixels.reshape(BLOCO, -1)
    return imagem


# Deitada: o que fica em cima depois de girada 90° no sentido horário está à esquerda.
foto = np.zeros((LINHAS * BLOCO, COLUNAS * BLOCO, 3), 'uint8')
foto[:ALTURA, :LARGURA // 2] = (255, 128, 0)
foto[:ALTURA, LARGURA // 2:LARGURA] = (0, 64, 255)

contexto = C.c_void_p(lib.heif_context_alloc())
codificador, imagem, propriedade = C.c_void_p(), C.c_void_p(), C.c_uint32()
chamar('heif_context_get_encoder_for_format', contexto, HEVC, C.byref(codificador))
chamar('heif_encoder_set_lossy_quality', codificador, 60)
blocos = (C.c_void_p * (COLUNAS * LINHAS))(*[
    bloco(foto[y * BLOCO:(y + 1) * BLOCO, x * BLOCO:(x + 1) * BLOCO]) for y in range(LINHAS) for x in range(COLUNAS)
])
chamar('heif_context_encode_grid', contexto, blocos, C.c_uint16(COLUNAS), C.c_uint16(LINHAS), codificador, None, C.byref(imagem))
item = lib.heif_image_handle_get_item_id(imagem)
irot = struct.unpack('>I', b'irot')[0]
chamar('heif_item_add_raw_property', contexto, item, irot, None, (C.c_uint8 * 1)(3), C.c_size_t(1), 1, C.byref(propriedade))
chamar('heif_context_set_primary_image', contexto, imagem)
chamar('heif_context_write_to_file', contexto, str(DESTINO).encode(), None)

# A medida real (menor que a grade) vai na caixa `ispe` e nos dados da grade.
dados = DESTINO.read_bytes()
grade = bytes([0, 0, LINHAS - 1, COLUNAS - 1])
for antes, depois in [
    (struct.pack('>II', COLUNAS * BLOCO, LINHAS * BLOCO), struct.pack('>II', LARGURA, ALTURA)),
    (grade + struct.pack('>HH', COLUNAS * BLOCO, LINHAS * BLOCO), grade + struct.pack('>HH', LARGURA, ALTURA)),
]:
    assert dados.count(antes) == 1
    dados = dados.replace(antes, depois)
DESTINO.write_bytes(dados)
assert pillow_heif.open_heif(DESTINO).size == (ALTURA, LARGURA)
print(DESTINO.name, len(dados))
