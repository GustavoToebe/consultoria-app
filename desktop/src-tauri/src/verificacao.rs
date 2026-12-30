//! Desafio "não sou robô" (Cloudflare Turnstile) do Desktop.
//!
//! A origem do aplicativo (`tauri.localhost`) não é aceita pelo widget, então ele roda numa janela própria, com uma página do
//! site como página principal. A janela não tem borda nem sombra e fica escondida; se a Cloudflare pede interação, a tela de
//! entrada reserva um espaço (`ui/VerificacaoNaJanela`), mede e manda o retângulo, validado e limitado aqui à janela
//! principal, e a janela vai para cima dele. Ela não tem capability (nenhum comando responde a ela), só navega no que o
//! desafio precisa e avisa por endereços interceptados aqui; o token sai no fragmento, que nunca viaja em pedido HTTP (o
//! WebView2 pode chegar a pedir o caminho, sem ele) e nunca vai a log.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, Once, PoisonError};
use std::time::Duration;

use serde::Deserialize;
use tauri::webview::{Color, NewWindowResponse};
use tauri::{
    AppHandle, Emitter, Listener, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tokio::sync::mpsc;
use url::Url;

use crate::config::ConfigDesktop;
use crate::erro::ErroDesktop;
use crate::janelas::LABEL_JANELA_PRINCIPAL;
use crate::sistema::EVENTO_JANELA_VISIBILIDADE;

/// Nenhuma capability pode casar com este prefixo (`capabilities/*.json`).
pub const PREFIXO_LABEL_VERIFICACAO: &str = "verificacao-";
const CAMINHO_PAGINA: &str = "/verificacao-desktop.html";
const CAMINHO_SAIDA: &str = "/verificacao-desktop/concluido";
const CAMINHO_INTERACAO: &str = "/verificacao-desktop/interacao";
const CAMINHO_FALHA: &str = "/verificacao-desktop/falha";
const CAMINHO_CANCELADO: &str = "/verificacao-desktop/cancelado";
/// Só para a janela principal: a Cloudflare vai pedir interação.
const EVENTO_INTERACAO: &str = "overtraining:verificacao-interacao";
const HOST_DO_DESAFIO: &str = "challenges.cloudflare.com";
/// Mesmo limite do campo `turnstileToken` na API.
const TAMANHO_MAXIMO_TOKEN: usize = 2048;
/// Até o token ou o pedido de interação; depois do pedido, a pessoa tem `ESPERA_MAXIMA`.
const ESPERA_SEM_INTERACAO: Duration = Duration::from_secs(30);
const ESPERA_MAXIMA: Duration = Duration::from_secs(180);
const TEXTO_FALHA: &str = "Não foi possível carregar a verificação de segurança.";

#[derive(Debug, PartialEq, Eq)]
enum Destino {
    Permitir,
    Token(String),
    Interacao,
    Falha,
    Cancelado,
    Bloquear,
}

/// Espaço reservado na tela, em px CSS, e a largura da tela na mesma unidade.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Area {
    x: f64,
    y: f64,
    largura: f64,
    altura: f64,
    largura_da_tela: f64,
}

/// A verificação em curso. `area` é `None` sem pedido de interação ou com o espaço fora de vista: a janela fica escondida.
struct Lugar {
    label: Option<String>,
    area: Option<Area>,
    /// A Cloudflare pediu interação e a janela ainda não recebeu o foco.
    focar: bool,
}

static LUGAR: Mutex<Lugar> = Mutex::new(Lugar {
    label: None,
    area: None,
    focar: false,
});

/// O teclado está na janela principal. Com o foco dentro do WebView2, `is_focused()` responde `false` no Windows (o tao só
/// olha a janela de fora), então vale o evento. Começa em `true`: quem abre a verificação acabou de enviar o formulário.
static PRINCIPAL_EM_FOCO: AtomicBool = AtomicBool::new(true);

/// Nunca segurar o lock ao chamar método de janela: eles esperam a thread principal, onde roda o evento que também o pega.
fn lugar() -> MutexGuard<'static, Lugar> {
    LUGAR.lock().unwrap_or_else(PoisonError::into_inner)
}

/// `#RRGGBB` dos tokens do tema, a cor do cartão onde a janela vai ficar.
fn cor_de_fundo(texto: &str) -> Option<Color> {
    let hex = texto.strip_prefix('#')?;
    if hex.len() != 6 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let [_, r, g, b] = u32::from_str_radix(hex, 16).ok()?.to_be_bytes();
    Some(Color(r, g, b, 255))
}

/// Converte o espaço medido pelo app em px físicos dentro do conteúdo da janela principal. A razão entre a largura física e
/// a da tela junta a escala do monitor e o zoom do app. `None` (medida inválida ou fora da janela) esconde a verificação.
fn retangulo_na_janela(
    area: &Area,
    janela: PhysicalSize<u32>,
) -> Option<(PhysicalPosition<i32>, PhysicalSize<u32>, f64)> {
    let valores = [
        area.x,
        area.y,
        area.largura,
        area.altura,
        area.largura_da_tela,
    ];
    if !valores.iter().all(|v| v.is_finite())
        || area.largura <= 0.0
        || area.altura <= 0.0
        || area.largura_da_tela <= 0.0
        || janela.width == 0
        || janela.height == 0
    {
        return None;
    }
    let (largura, altura) = (f64::from(janela.width), f64::from(janela.height));
    let escala = largura / area.largura_da_tela;
    let (esquerda, topo) = (area.x * escala, area.y * escala);
    let direita = (area.x + area.largura) * escala;
    let base = (area.y + area.altura) * escala;
    // Folga de 1 px para o arredondamento.
    if esquerda < -1.0 || topo < -1.0 || direita > largura + 1.0 || base > altura + 1.0 {
        return None;
    }
    let (x0, y0) = (esquerda.round().max(0.0), topo.round().max(0.0));
    let (x1, y1) = (direita.round().min(largura), base.round().min(altura));
    if x1 - x0 < 1.0 || y1 - y0 < 1.0 {
        return None;
    }
    Some((
        PhysicalPosition::new(x0 as i32, y0 as i32),
        PhysicalSize::new((x1 - x0) as u32, (y1 - y0) as u32),
        escala,
    ))
}

/// Põe a janela sobre o espaço (e a mostra) ou a esconde.
fn aplicar(app: &AppHandle) {
    let (label, area) = {
        let atual = lugar();
        (atual.label.clone(), atual.area)
    };
    let Some(janela) = label.and_then(|l| app.get_webview_window(&l)) else {
        return;
    };
    let Some(principal) = app.get_webview_window(LABEL_JANELA_PRINCIPAL) else {
        return;
    };
    let destino = area.and_then(|area| {
        let (posicao, tamanho, escala) = retangulo_na_janela(&area, principal.inner_size().ok()?)?;
        let origem = principal.inner_position().ok()?;
        let posicao = PhysicalPosition::new(origem.x + posicao.x, origem.y + posicao.y);
        Some((posicao, tamanho, escala))
    });
    let Some((posicao, tamanho, escala)) = destino else {
        let _ = janela.hide();
        return;
    };
    // Posição antes do tamanho: mudar de monitor pode redimensionar pela escala.
    let _ = janela.set_position(posicao);
    let _ = janela.set_size(tamanho);
    if let Ok(fator) = janela.scale_factor() {
        let _ = janela.set_zoom(escala / fator);
    }
    let _ = janela.show();
    // O foco só vai uma vez, quando há o que fazer na caixa, e nunca tira a pessoa de outro programa.
    let focar = std::mem::take(&mut lugar().focar);
    if focar {
        let _ = janela.set_focusable(true);
        if PRINCIPAL_EM_FOCO.load(Ordering::Relaxed) {
            let _ = janela.set_focus();
        }
    }
}

/// Página no mesmo site da API configurada: `url_api` já passou por `validar_url_api` (produção só `overtraining.app`;
/// `localhost` só em desenvolvimento e homologação).
fn url_da_pagina(url_api: &str, tema: &str) -> Result<Url, ErroDesktop> {
    let mut pagina = Url::parse(url_api)
        .and_then(|api| api.join(CAMINHO_PAGINA))
        .map_err(|_| ErroDesktop::ConfiguracaoInvalida("Endereço da API inválido.".to_string()))?;
    let tema = if tema == "claro" { "claro" } else { "escuro" };
    pagina.query_pairs_mut().append_pair("tema", tema);
    Ok(pagina)
}

fn destino_da_navegacao(pagina: &Url, url: &Url) -> Destino {
    if url.scheme() == "about" {
        return Destino::Permitir;
    }
    if url.origin() == pagina.origin() {
        if url.path() == pagina.path() {
            return Destino::Permitir;
        }
        if url.path() == CAMINHO_SAIDA {
            return match url.fragment() {
                Some(token)
                    if !token.is_empty()
                        && token.len() <= TAMANHO_MAXIMO_TOKEN
                        && token.chars().all(|c| c.is_ascii_graphic() && c != '%') =>
                {
                    Destino::Token(token.to_string())
                }
                _ => Destino::Bloquear,
            };
        }
        if url.query().is_none() && url.fragment().is_none() {
            match url.path() {
                CAMINHO_INTERACAO => return Destino::Interacao,
                CAMINHO_FALHA => return Destino::Falha,
                CAMINHO_CANCELADO => return Destino::Cancelado,
                _ => {}
            }
        }
        return Destino::Bloquear;
    }
    if url.scheme() == "https" && url.host_str() == Some(HOST_DO_DESAFIO) && url.port().is_none() {
        return Destino::Permitir;
    }
    Destino::Bloquear
}

fn nao_concluida(mensagem: &str) -> ErroDesktop {
    ErroDesktop::VerificacaoNaoConcluida(mensagem.to_string())
}

fn so_a_principal(janela: &WebviewWindow) -> Result<(), ErroDesktop> {
    if janela.label() != LABEL_JANELA_PRINCIPAL {
        return Err(ErroDesktop::NaoAutorizado(
            "A verificação só abre pela janela principal.".to_string(),
        ));
    }
    Ok(())
}

fn destruir_janelas(app: &AppHandle) {
    for (label, anterior) in app.webview_windows() {
        if label.starts_with(PREFIXO_LABEL_VERIFICACAO) {
            let _ = anterior.destroy();
        }
    }
}

/// Espaço reservado na tela (ou `None`, fora de vista). O app chama a cada mudança de posição, tamanho ou rolagem.
#[tauri::command]
pub fn verificacao_humana_posicionar(
    app: AppHandle,
    janela: WebviewWindow,
    area: Option<Area>,
) -> Result<(), ErroDesktop> {
    so_a_principal(&janela)?;
    {
        // Medida atrasada, de uma verificação que já terminou, não fica para a próxima.
        let mut atual = lugar();
        if atual.label.is_some() {
            atual.area = area;
        }
    }
    aplicar(&app);
    Ok(())
}

/// A tela saiu ou a pessoa desistiu.
#[tauri::command]
pub fn verificacao_humana_cancelar(
    app: AppHandle,
    janela: WebviewWindow,
) -> Result<(), ErroDesktop> {
    so_a_principal(&janela)?;
    {
        let mut atual = lugar();
        atual.label = None;
        atual.area = None;
        atual.focar = false;
    }
    destruir_janelas(&app);
    Ok(())
}

/// Abre a janela do desafio (escondida até `posicionar`) e devolve o token como resposta do próprio comando: só quem chamou
/// o recebe. `Ok(None)` é desistência. `async` porque criar janela em comando síncrono trava no Windows.
#[tauri::command]
pub async fn verificacao_humana_resolver(
    app: AppHandle,
    janela: WebviewWindow,
    config: State<'_, ConfigDesktop>,
    tema: String,
    fundo: String,
) -> Result<Option<String>, ErroDesktop> {
    so_a_principal(&janela)?;
    let cor = cor_de_fundo(&fundo)
        .ok_or_else(|| ErroDesktop::ConfiguracaoInvalida("Cor de fundo inválida.".to_string()))?;
    let mut pagina = url_da_pagina(&config.url_api, &tema)?;
    pagina
        .query_pairs_mut()
        .append_pair("modo", "no-lugar")
        .append_pair("fundo", &fundo[1..]);

    // A janela principal que se move leva a verificação junto (no Windows ela não anda sozinha). Um ouvinte só: não há como
    // tirá-lo depois.
    static ACOMPANHA: Once = Once::new();
    ACOMPANHA.call_once(|| {
        let app = app.clone();
        janela.on_window_event(move |evento| match evento {
            WindowEvent::Moved(_)
            | WindowEvent::Resized(_)
            | WindowEvent::ScaleFactorChanged { .. } => aplicar(&app),
            WindowEvent::Focused(focada) => PRINCIPAL_EM_FOCO.store(*focada, Ordering::Relaxed),
            _ => {}
        });
    });

    // Uma janela por vez: a anterior (tela que já saiu) fecha e o comando dela termina como desistência.
    destruir_janelas(&app);
    static SEQUENCIA: AtomicU64 = AtomicU64::new(0);
    let label = format!(
        "{PREFIXO_LABEL_VERIFICACAO}{}",
        SEQUENCIA.fetch_add(1, Ordering::Relaxed)
    );
    {
        let mut atual = lugar();
        atual.label = Some(label.clone());
        atual.area = None;
        atual.focar = false;
    }

    let falha_ao_abrir =
        |_| ErroDesktop::Interno("Não foi possível abrir a janela de verificação.".to_string());
    let (canal, mut sinais) = mpsc::unbounded_channel::<Destino>();
    let canal_da_navegacao = canal.clone();
    let origem = pagina.clone();
    let nova = WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(pagina))
        // Sem barra, o título é só o nome da janela para o leitor de tela.
        .title("Overtraining: verificação de segurança")
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .skip_taskbar(true)
        // Escondida a Cloudflare conclui no WebView2 (conferido em 29/12 com este tamanho); o definitivo vem do app.
        .inner_size(400.0, 360.0)
        .visible(false)
        .focused(false)
        .focusable(false)
        .background_color(cor)
        .parent(&janela)
        .map_err(falha_ao_abrir)?
        .on_navigation(move |url| match destino_da_navegacao(&origem, url) {
            Destino::Permitir => true,
            Destino::Bloquear => false,
            sinal => {
                let _ = canal_da_navegacao.send(sinal);
                false
            }
        })
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()
        .map_err(falha_ao_abrir)?;
    let canal_da_janela = canal.clone();
    let em_foco = Arc::new(AtomicBool::new(false));
    let foco_da_janela = em_foco.clone();
    nova.on_window_event(move |evento| match evento {
        WindowEvent::Focused(focada) => foco_da_janela.store(*focada, Ordering::Relaxed),
        WindowEvent::Destroyed => {
            let _ = canal_da_janela.send(Destino::Cancelado);
        }
        _ => {}
    });
    // Cancelada antes de a janela existir.
    if lugar().label.as_deref() != Some(label.as_str()) {
        let _ = nova.destroy();
        return Ok(None);
    }
    // Janela principal ocultada (bandeja): a dona escondida não esconde a filha no Windows.
    let ouvinte = app.listen_any(EVENTO_JANELA_VISIBILIDADE, move |evento| {
        if evento.payload().contains("false") {
            let _ = canal.send(Destino::Cancelado);
        }
    });
    aplicar(&app);

    let mut prazo = ESPERA_SEM_INTERACAO;
    let desfecho = loop {
        match tokio::time::timeout(prazo, sinais.recv()).await {
            Ok(Some(Destino::Interacao)) => {
                prazo = ESPERA_MAXIMA;
                lugar().focar = true;
                aplicar(&app);
                let _ = app.emit_to(LABEL_JANELA_PRINCIPAL, EVENTO_INTERACAO, ());
            }
            Ok(Some(Destino::Token(token))) => break Ok(Some(token)),
            Ok(Some(Destino::Falha)) => break Err(nao_concluida(TEXTO_FALHA)),
            Ok(_) => break Ok(None),
            Err(_) => break Err(nao_concluida("A verificação demorou demais.")),
        }
    };

    app.unlisten(ouvinte);
    let tinha_o_foco = em_foco.load(Ordering::Relaxed);
    let _ = nova.destroy();
    if tinha_o_foco {
        let _ = janela.set_focus();
    }
    let mut atual = lugar();
    if atual.label.as_deref() == Some(label.as_str()) {
        atual.label = None;
        atual.area = None;
        atual.focar = false;
    }
    drop(atual);
    desfecho
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(texto: &str) -> Url {
        Url::parse(texto).expect("URL de teste válida")
    }

    #[test]
    fn a_pagina_fica_no_site_da_api_e_so_aceita_os_dois_temas() {
        assert_eq!(
            url_da_pagina("https://overtraining.app/api", "claro")
                .unwrap()
                .as_str(),
            "https://overtraining.app/verificacao-desktop.html?tema=claro"
        );
        assert_eq!(
            url_da_pagina("http://localhost:8088/api", "x&url=https://evil.example")
                .unwrap()
                .as_str(),
            "http://localhost:8088/verificacao-desktop.html?tema=escuro"
        );
    }

    #[test]
    fn navega_so_na_propria_pagina_no_desafio_e_em_about() {
        let pagina = url_da_pagina("https://overtraining.app/api", "escuro").unwrap();
        for permitida in [
            pagina.as_str(),
            "https://overtraining.app/verificacao-desktop.html",
            "https://challenges.cloudflare.com/turnstile/v0/x",
            "about:blank",
        ] {
            assert_eq!(
                destino_da_navegacao(&pagina, &url(permitida)),
                Destino::Permitir,
                "{permitida}"
            );
        }
        for bloqueada in [
            "https://overtraining.app/",
            "https://overtraining.app/entrar",
            "http://overtraining.app/verificacao-desktop.html",
            "https://overtraining.app.evil.example/verificacao-desktop.html",
            "https://evil.example/verificacao-desktop/concluido#token",
            "https://challenges.cloudflare.com.evil.example/",
            "http://challenges.cloudflare.com/",
            "https://challenges.cloudflare.com:8443/",
            "data:text/html,x",
        ] {
            assert_eq!(
                destino_da_navegacao(&pagina, &url(bloqueada)),
                Destino::Bloquear,
                "{bloqueada}"
            );
        }
    }

    #[test]
    fn o_token_so_vale_no_fragmento_do_caminho_de_saida() {
        let pagina = url_da_pagina("https://overtraining.app/api", "escuro").unwrap();
        let saida = "https://overtraining.app/verificacao-desktop/concluido";
        assert_eq!(
            destino_da_navegacao(&pagina, &url(&format!("{saida}#0.abc-DEF_1"))),
            Destino::Token("0.abc-DEF_1".to_string())
        );
        let grande = "a".repeat(TAMANHO_MAXIMO_TOKEN + 1);
        for ruim in [
            saida.to_string(),
            format!("{saida}#"),
            format!("{saida}?token=abc"),
            format!("{saida}#{grande}"),
            format!("{saida}#com espaco"),
        ] {
            assert_eq!(
                destino_da_navegacao(&pagina, &url(&ruim)),
                Destino::Bloquear
            );
        }
    }

    #[test]
    fn os_avisos_da_pagina_so_valem_no_caminho_exato() {
        let pagina = url_da_pagina("https://overtraining.app/api", "escuro").unwrap();
        for (caminho, esperado) in [
            ("interacao", Destino::Interacao),
            ("falha", Destino::Falha),
            ("cancelado", Destino::Cancelado),
        ] {
            let exato = format!("https://overtraining.app/verificacao-desktop/{caminho}");
            assert_eq!(destino_da_navegacao(&pagina, &url(&exato)), esperado);
            for ruim in [
                format!("{exato}?x=1"),
                format!("{exato}#x"),
                format!("{exato}/x"),
                format!("https://evil.example/verificacao-desktop/{caminho}"),
            ] {
                assert_eq!(
                    destino_da_navegacao(&pagina, &url(&ruim)),
                    Destino::Bloquear,
                    "{ruim}"
                );
            }
        }
    }

    #[test]
    fn a_cor_de_fundo_so_aceita_rrggbb() {
        assert_eq!(cor_de_fundo("#0F0f10"), Some(Color(15, 15, 16, 255)));
        for ruim in ["", "#fff", "0F0F0F", "#0F0F0F00", "#+F0F0F", "#ggg000"] {
            assert_eq!(cor_de_fundo(ruim), None, "{ruim}");
        }
    }

    fn area(x: f64, y: f64, largura: f64, altura: f64, largura_da_tela: f64) -> Area {
        Area {
            x,
            y,
            largura,
            altura,
            largura_da_tela,
        }
    }

    fn retangulo(area: Area, janela: (u32, u32)) -> Option<(i32, i32, u32, u32)> {
        retangulo_na_janela(&area, PhysicalSize::new(janela.0, janela.1))
            .map(|(p, t, _)| (p.x, p.y, t.width, t.height))
    }

    #[test]
    fn o_retangulo_segue_a_escala_do_monitor_e_o_zoom_do_app() {
        // Monitor a 150%, sem zoom: 1500 px físicos para 1000 px CSS.
        assert_eq!(
            retangulo(area(100.0, 200.0, 360.0, 65.0, 1000.0), (1500, 900)),
            Some((150, 300, 540, 98))
        );
        // Zoom de 125% num monitor a 100%: a tela CSS encolhe para 800 px.
        let (_, _, escala) = retangulo_na_janela(
            &area(100.0, 200.0, 360.0, 65.0, 800.0),
            PhysicalSize::new(1000, 700),
        )
        .unwrap();
        assert_eq!(escala, 1.25);
        // Sobra de arredondamento é cortada na borda da janela.
        assert_eq!(
            retangulo(area(-0.4, 0.0, 1000.6, 65.0, 1000.0), (1000, 700)),
            Some((0, 0, 1000, 65))
        );
    }

    #[test]
    fn medida_invalida_ou_fora_da_janela_nao_aparece() {
        let janela = (1000, 700);
        for ruim in [
            area(-10.0, 100.0, 360.0, 65.0, 1000.0),
            area(100.0, -10.0, 360.0, 65.0, 1000.0),
            area(700.0, 100.0, 360.0, 65.0, 1000.0),
            area(100.0, 660.0, 360.0, 65.0, 1000.0),
            area(100.0, 100.0, 0.0, 65.0, 1000.0),
            area(100.0, 100.0, 360.0, -65.0, 1000.0),
            area(100.0, 100.0, 360.0, 65.0, 0.0),
            area(f64::NAN, 100.0, 360.0, 65.0, 1000.0),
            area(100.0, 100.0, f64::INFINITY, 65.0, 1000.0),
        ] {
            assert_eq!(retangulo(ruim, janela), None, "{ruim:?}");
        }
        // Minimizada, a janela principal mede zero.
        assert_eq!(retangulo(area(0.0, 0.0, 360.0, 65.0, 1000.0), (0, 0)), None);
    }
}
