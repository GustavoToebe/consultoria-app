"""Mede a abertura do aplicativo de computador (Windows): do clique à marca, à janelinha sair e à tela parada.

Um clique em `medir-abertura.cmd` (ou `python medir-abertura.py [caminho-do-exe]`). Sem argumento, mede a versão
instalada. O aplicativo precisa estar fechado (bandeja: "Sair do Overtraining") e não é encerrado pelo script.

Medida a frio: desligue antes "Iniciar com o sistema" (Sobre e diagnóstico), use "Reiniciar" (com "Desligar" o Windows
não zera o tempo ligado) e rode assim que entrar. Medida quente: feche pela bandeja e rode de novo.

Guarda só tempos (`medir-abertura.csv`, ao lado). Lê três linhas de pontos de cada janela do aplicativo, só na memória:
nada de imagem vai para o disco.
"""
import ctypes
import ctypes.wintypes as w
import datetime
import os
import subprocess
import sys
import time

u, g, d, k = ctypes.windll.user32, ctypes.windll.gdi32, ctypes.windll.dwmapi, ctypes.windll.kernel32
u.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
u.GetDC.restype = ctypes.c_void_p
u.ReleaseDC.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
g.CreateCompatibleDC.restype = g.CreateDIBSection.restype = g.SelectObject.restype = ctypes.c_void_p
g.CreateCompatibleDC.argtypes = [ctypes.c_void_p]
g.CreateDIBSection.argtypes = [ctypes.c_void_p, ctypes.c_void_p, w.UINT, ctypes.c_void_p, ctypes.c_void_p, w.DWORD]
g.SelectObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
g.BitBlt.argtypes = [ctypes.c_void_p] + [ctypes.c_int] * 4 + [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, w.DWORD]
g.DeleteObject.argtypes = g.DeleteDC.argtypes = [ctypes.c_void_p]
k.GetTickCount64.restype = ctypes.c_ulonglong

# Parada por este tempo, a tela está pronta para usar.
PARADA_MS = 2000
LIMITE_S = 30
INSTALADO = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Overtraining", "overtraining-desktop.exe")


def janelas(pid):
    """Área útil (sem a sombra, dentro da tela) de cada janela visível e não encoberta do processo."""
    area = w.RECT()
    u.SystemParametersInfoW(0x30, 0, ctypes.byref(area), 0)  # área de trabalho: a barra de tarefas fica de fora
    achadas = []

    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def cada(h, _):
        dono = w.DWORD()
        u.GetWindowThreadProcessId(h, ctypes.byref(dono))
        if dono.value != pid or not u.IsWindowVisible(h):
            return True
        encoberta = ctypes.c_int()
        d.DwmGetWindowAttribute(h, 14, ctypes.byref(encoberta), 4)
        r, canto = w.RECT(), w.POINT()
        u.GetClientRect(h, ctypes.byref(r))
        u.ClientToScreen(h, ctypes.byref(canto))
        x, y = max(canto.x, area.left), max(canto.y, area.top)
        larg = min(canto.x + r.right, area.right) - x
        alt = min(canto.y + r.bottom, area.bottom) - y
        if larg > 100 and alt > 100 and not encoberta.value:
            achadas.append((x, y, larg, alt))
        return True

    u.EnumWindows(cada, 0)
    return achadas


def amostra(x, y, larg, alt):
    """Três linhas de pontos (B, G, R) do retângulo, a 22%, 50% e 75% da altura: rápido o bastante para pegar um piscar."""
    tela = u.GetDC(None)
    dc = g.CreateCompatibleDC(tela)
    cabecalho = (ctypes.c_uint32 * 11)(40, larg, (-3) & 0xFFFFFFFF, 1 | 32 << 16)
    bits = ctypes.c_void_p()
    bmp = g.CreateDIBSection(dc, cabecalho, 0, ctypes.byref(bits), None, 0)
    velho = g.SelectObject(dc, bmp)
    for linha, fracao in enumerate((0.22, 0.5, 0.75)):
        g.BitBlt(dc, 0, linha, larg, 1, tela, x, y + int(alt * fracao), 0x40CC0020)  # SRCCOPY | CAPTUREBLT
    dados = ctypes.string_at(bits, larg * 3 * 4)
    g.SelectObject(dc, velho)
    g.DeleteObject(bmp)
    g.DeleteDC(dc)
    u.ReleaseDC(None, tela)
    return [dados[i : i + 3] for i in range(0, len(dados), 8)]


def medir(exe):
    inicio = time.perf_counter()
    processo = subprocess.Popen([exe])
    marcos = {"janela": None, "marca": None, "principal": None, "parada": None}
    lisos, intervalos = [], []
    anterior, mudou_em, ultima = None, 0, None
    while (agora := (time.perf_counter() - inicio) * 1000) < LIMITE_S * 1000:
        visiveis = janelas(processo.pid)
        if not visiveis:
            time.sleep(0.005)
            continue
        if marcos["janela"] is None:
            marcos["janela"] = agora
        maior = max(visiveis, key=lambda j: j[2] * j[3])
        pontos = amostra(*maior)
        agora = (time.perf_counter() - inicio) * 1000
        if ultima is not None:
            intervalos.append(agora - ultima)
        ultima = agora
        vermelho = any(p[2] > 170 and p[1] < 70 and p[0] < 80 for p in pontos)
        if vermelho and marcos["marca"] is None:
            marcos["marca"] = agora
        # Só a principal é larga: a janelinha tem 300 pixels lógicos.
        principal = maior[2] > 700 and len(visiveis) == 1
        if principal and marcos["principal"] is None:
            marcos["principal"] = agora
        # Tudo de uma cor: tela preta ou branca.
        comum = max(set(pontos[::11]), key=pontos[::11].count)
        if sum(p == comum for p in pontos) > 0.998 * len(pontos):
            lisos.append(round(agora))
        diferentes = len(pontos) if anterior is None or len(anterior) != len(pontos) else sum(a != b for a, b in zip(anterior, pontos))
        anterior = pontos
        if diferentes > 0.005 * len(pontos):
            mudou_em = agora
        elif marcos["principal"] is not None and agora - mudou_em > PARADA_MS:
            marcos["parada"] = max(mudou_em, marcos["principal"])
            break
    intervalos.sort()
    return processo, marcos, lisos, round(intervalos[int(len(intervalos) * 0.95)]) if intervalos else None


def ja_aberto(exe):
    nome = os.path.basename(exe).lower()
    saida = subprocess.run(["tasklist", "/FI", f"IMAGENAME eq {nome}", "/NH"], capture_output=True, text=True, errors="replace")
    return nome in saida.stdout.lower()


def principal():
    exe = sys.argv[1] if len(sys.argv) > 1 else INSTALADO
    if not os.path.isfile(exe):
        sys.exit(f"Não achei o aplicativo em {exe}")
    if ja_aberto(exe):
        sys.exit('O Overtraining está aberto. Feche pela bandeja ("Sair do Overtraining") e rode de novo.')
    ligado_ha = k.GetTickCount64() / 1000
    quando = "frio" if ligado_ha < 600 else "quente"
    _, marcos, lisos, intervalo = medir(exe)
    texto = {nome: "" if valor is None else str(round(valor)) for nome, valor in marcos.items()}
    print(f"Computador ligado há {ligado_ha / 60:.0f} min ({quando}). Tempos a partir do clique, em ms:")
    print(f"  primeira janela: {texto['janela']}\n  marca na tela:   {texto['marca']}\n  janelinha saiu:  {texto['principal']}\n  tela parada:     {texto['parada']}")
    print(f"  amostras de uma cor só (preto ou branco): {len(lisos)} {lisos[:6]}; uma amostra a cada {intervalo} ms (95%)")
    arquivo = os.path.join(os.path.dirname(os.path.abspath(__file__)), "medir-abertura.csv")
    novo = not os.path.exists(arquivo)
    with open(arquivo, "a", encoding="utf-8") as f:
        if novo:
            f.write("quando;ligado_ha_min;estado;janela_ms;marca_ms;janelinha_saiu_ms;parada_ms;quadros_lisos\n")
        f.write(f"{datetime.datetime.now():%Y-%m-%d %H:%M};{ligado_ha / 60:.0f};{quando};{texto['janela']};{texto['marca']};{texto['principal']};{texto['parada']};{len(lisos)}\n")
    print(f"Anotado em {arquivo}. O aplicativo continua aberto.")


if __name__ == "__main__":
    principal()
