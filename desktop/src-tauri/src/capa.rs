//! Capa da janela de início, só no Windows: o WebView2 leva de centenas de milissegundos a segundos para desenhar a primeira
//! página, e até lá a janela seria só o fundo escuro. Esta é uma janela nativa com a marca, completa no primeiro quadro, por
//! cima da janelinha; sai quando a página avisa que desenhou (`inicio_primeiro_desenho`). O `capa.png` é o topo do
//! `inicio-desktop.html` (`desktop/scripts/gerar-capa.mjs`).
//!
//! `encobrir` é a outra metade: a principal carrega desenhando sem aparecer (`inicio.rs`).
//!
//! Declarações próprias de user32, gdi32 e dwmapi: são poucas, sem crate nova.

use tauri::{PhysicalPosition, PhysicalSize};

/// Onde a capa está, em pixels da tela: a janelinha nasce por baixo, no mesmo lugar.
#[derive(Debug, Clone, Copy)]
pub struct Lugar {
    pub posicao: PhysicalPosition<i32>,
    pub tamanho: PhysicalSize<u32>,
}

#[cfg(windows)]
pub use nativa::{compor, encobrir, mostrar, tirar};

/// No macOS a página aparece depressa e a janela abre como sempre.
#[cfg(not(windows))]
pub fn mostrar() -> Option<Lugar> {
    None
}

#[cfg(not(windows))]
pub fn tirar(_app: &tauri::AppHandle) {}

/// Sem como encobrir, a principal fica escondida até estar pronta.
#[cfg(not(windows))]
pub fn encobrir(_janela: &tauri::WebviewWindow, _sim: bool) -> bool {
    false
}

#[cfg(not(windows))]
pub fn compor() {}

#[cfg(windows)]
mod nativa {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicIsize, Ordering};

    use tauri::{AppHandle, PhysicalPosition, PhysicalSize, WebviewWindow};

    use super::Lugar;
    use crate::inicio::{ALTURA, LARGURA};

    const IMAGEM: &[u8] = include_bytes!("capa.png");

    static JANELA: AtomicIsize = AtomicIsize::new(0);

    type Alca = *mut c_void;

    #[repr(C)]
    struct Ponto {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct Tamanho {
        largura: i32,
        altura: i32,
    }

    #[repr(C)]
    struct Mistura {
        operacao: u8,
        marcas: u8,
        alfa: u8,
        formato: u8,
    }

    /// `BITMAPINFOHEADER`.
    #[repr(C)]
    struct CabecalhoDoBitmap {
        tamanho: u32,
        largura: i32,
        altura: i32,
        planos: u16,
        bits: u16,
        resto: [u32; 6],
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn CreateWindowExW(
            extras: u32,
            classe: *const u16,
            titulo: *const u16,
            estilo: u32,
            x: i32,
            y: i32,
            largura: i32,
            altura: i32,
            pai: Alca,
            menu: Alca,
            instancia: Alca,
            parametro: Alca,
        ) -> Alca;
        fn UpdateLayeredWindow(
            janela: Alca,
            tela: Alca,
            posicao: *const Ponto,
            tamanho: *const Tamanho,
            origem: Alca,
            canto: *const Ponto,
            cor: u32,
            mistura: *const Mistura,
            marcas: u32,
        ) -> i32;
        fn ShowWindow(janela: Alca, comando: i32) -> i32;
        fn DestroyWindow(janela: Alca) -> i32;
        fn GetDpiForSystem() -> u32;
        fn GetSystemMetrics(indice: i32) -> i32;
    }

    #[link(name = "gdi32")]
    unsafe extern "system" {
        fn CreateCompatibleDC(contexto: Alca) -> Alca;
        fn CreateDIBSection(
            contexto: Alca,
            cabecalho: *const CabecalhoDoBitmap,
            uso: u32,
            pontos: *mut *mut u8,
            secao: Alca,
            deslocamento: u32,
        ) -> Alca;
        fn SelectObject(contexto: Alca, objeto: Alca) -> Alca;
        fn DeleteObject(objeto: Alca) -> i32;
        fn DeleteDC(contexto: Alca) -> i32;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmSetWindowAttribute(
            janela: Alca,
            atributo: u32,
            valor: *const c_void,
            tamanho: u32,
        ) -> i32;
        fn DwmFlush() -> i32;
    }

    /// Encoberta (`DWMWA_CLOAK`), a janela conta como mostrada para o WebView2 e não aparece na tela.
    pub fn encobrir(janela: &WebviewWindow, sim: bool) -> bool {
        const DWMWA_CLOAK: u32 = 13;
        let Ok(alca) = janela.hwnd() else {
            return false;
        };
        let valor = i32::from(sim);
        // SAFETY: a alça é da janela viva emprestada; o valor é um `BOOL` de 4 bytes.
        unsafe { DwmSetWindowAttribute(alca.0, DWMWA_CLOAK, (&raw const valor).cast(), 4) == 0 }
    }

    /// Espera o Windows compor o quadro, para uma janela só sair depois de a outra estar na tela.
    pub fn compor() {
        // SAFETY: sem parâmetros.
        unsafe {
            DwmFlush();
        }
    }

    /// Cantos como os que o Windows 11 dá à janelinha; o bitmap em camadas usa cores já multiplicadas pelo alfa.
    fn arredondar(pontos: &mut [u8], tamanho: PhysicalSize<u32>, raio: f32) {
        let fora = |posicao: u32, lado: u32| {
            let meio = posicao as f32 + 0.5;
            (raio - meio).max(meio - (lado as f32 - raio)).max(0.0)
        };
        for (indice, ponto) in pontos.as_chunks_mut::<4>().0.iter_mut().enumerate() {
            let (x, y) = (indice as u32 % tamanho.width, indice as u32 / tamanho.width);
            let cobertura = (raio + 0.5 - fora(x, tamanho.width).hypot(fora(y, tamanho.height)))
                .clamp(0.0, 1.0);
            if cobertura < 1.0 {
                for cor in ponto {
                    *cor = (f32::from(*cor) * cobertura).round() as u8;
                }
            }
        }
    }

    fn tamanho_na_escala(dpi: u32) -> PhysicalSize<u32> {
        let escalar = |logico: f64| (logico * f64::from(dpi.max(96)) / 96.0).round() as u32;
        PhysicalSize::new(escalar(LARGURA), escalar(ALTURA))
    }

    /// A imagem no tamanho pedido, na ordem de cores do Windows (BGRA), com os cantos arredondados.
    fn pontos_da_capa(tamanho: PhysicalSize<u32>) -> Option<Vec<u8>> {
        let imagem = image::load_from_memory_with_format(IMAGEM, image::ImageFormat::Png)
            .ok()?
            .to_rgba8();
        let mut pontos = image::imageops::resize(
            &imagem,
            tamanho.width,
            tamanho.height,
            image::imageops::FilterType::Triangle,
        )
        .into_raw();
        for ponto in pontos.as_chunks_mut::<4>().0 {
            ponto.swap(0, 2);
            ponto[3] = 0xFF;
        }
        arredondar(
            &mut pontos,
            tamanho,
            8.0 * tamanho.width as f32 / LARGURA as f32,
        );
        Some(pontos)
    }

    /// Põe a capa no centro do monitor principal. Só pode ser chamada na thread principal, que é quem a tira (`tirar`).
    /// Qualquer falha devolve `None` e o aplicativo abre sem capa.
    pub fn mostrar() -> Option<Lugar> {
        // SAFETY: chamadas sem ponteiro de entrada.
        let (dpi, tela_largura, tela_altura) =
            unsafe { (GetDpiForSystem(), GetSystemMetrics(0), GetSystemMetrics(1)) };
        let tamanho = tamanho_na_escala(dpi);
        let pontos = pontos_da_capa(tamanho)?;
        let (largura, altura) = (tamanho.width as i32, tamanho.height as i32);
        let posicao =
            PhysicalPosition::new((tela_largura - largura) / 2, (tela_altura - altura) / 2);

        let classe: Vec<u16> = "STATIC\0".encode_utf16().collect();
        // Em camadas, por cima, fora da barra de tarefas e sem tomar o foco. Janela "de ferramenta" também não conta como
        // cobertura para o Chromium: a página por baixo continua desenhando.
        const EXTRAS: u32 = 0x0008_0000 | 0x0000_0008 | 0x0000_0080 | 0x0800_0000;
        const WS_POPUP: u32 = 0x8000_0000;
        // SAFETY: textos terminados em zero e vivos durante a chamada; classe do sistema; o bitmap tem exatamente
        // `largura * altura * 4` bytes, o mesmo que `pontos`; todo objeto criado é solto aqui, menos a janela.
        unsafe {
            let janela = CreateWindowExW(
                EXTRAS,
                classe.as_ptr(),
                null(),
                WS_POPUP,
                posicao.x,
                posicao.y,
                largura,
                altura,
                null_mut(),
                null_mut(),
                null_mut(),
                null_mut(),
            );
            if janela.is_null() {
                return None;
            }
            let contexto = CreateCompatibleDC(null_mut());
            let cabecalho = CabecalhoDoBitmap {
                tamanho: size_of::<CabecalhoDoBitmap>() as u32,
                largura,
                // Negativa: a primeira linha é a de cima.
                altura: -altura,
                planos: 1,
                bits: 32,
                resto: [0; 6],
            };
            let mut destino: *mut u8 = null_mut();
            let bitmap = CreateDIBSection(contexto, &cabecalho, 0, &mut destino, null_mut(), 0);
            let mut pintada = false;
            if !bitmap.is_null() && !destino.is_null() {
                std::ptr::copy_nonoverlapping(pontos.as_ptr(), destino, pontos.len());
                let antigo = SelectObject(contexto, bitmap);
                let mistura = Mistura {
                    operacao: 0,
                    marcas: 0,
                    alfa: 255,
                    formato: 1,
                };
                pintada = UpdateLayeredWindow(
                    janela,
                    null_mut(),
                    &Ponto {
                        x: posicao.x,
                        y: posicao.y,
                    },
                    &Tamanho { largura, altura },
                    contexto,
                    &Ponto { x: 0, y: 0 },
                    0,
                    &mistura,
                    2,
                ) != 0;
                SelectObject(contexto, antigo);
            }
            if !bitmap.is_null() {
                DeleteObject(bitmap);
            }
            DeleteDC(contexto);
            if !pintada {
                DestroyWindow(janela);
                return None;
            }
            // Sem ativar: o foco é da janelinha.
            ShowWindow(janela, 4);
            JANELA.store(janela as isize, Ordering::SeqCst);
        }
        Some(Lugar { posicao, tamanho })
    }

    /// Tira a capa, de qualquer thread; chamar de novo não faz nada.
    pub fn tirar(app: &AppHandle) {
        let _ = app.run_on_main_thread(|| {
            let janela = JANELA.swap(0, Ordering::SeqCst);
            if janela != 0 {
                // SAFETY: criada por `mostrar` nesta mesma thread e destruída uma vez só (o `swap`).
                unsafe {
                    DestroyWindow(janela as Alca);
                }
            }
        });
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn a_capa_acompanha_a_escala_e_traz_a_marca() {
            let tamanho = tamanho_na_escala(120);
            assert_eq!((tamanho.width, tamanho.height), (375, 425));
            let pontos = pontos_da_capa(tamanho).expect("o capa.png é um PNG válido");
            assert_eq!(pontos.len(), 375 * 425 * 4);
            // O canto é transparente, o pé da janela é o fundo da página (#0A0A0A) e há o vermelho da marca, já em BGRA.
            assert_eq!(&pontos[pontos.len() - 4..], &[0, 0, 0, 0]);
            let pe = (424 * 375 + 187) * 4;
            assert_eq!(&pontos[pe..pe + 4], &[0x0A, 0x0A, 0x0A, 0xFF]);
            assert!(
                pontos
                    .as_chunks::<4>()
                    .0
                    .contains(&[0x2A, 0x1D, 0xE1, 0xFF])
            );
        }
    }
}
