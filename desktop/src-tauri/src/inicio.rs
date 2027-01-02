//! Janela de início: aparece primeiro, com a marca, enquanto a versão nova é procurada e a principal carrega encoberta. Até a
//! decisão (instalar ou abrir) a principal não renova a sessão, não chama a API e não abre o banco: a instalação não tem o que
//! perder. Decidido e carregado, a principal aparece pronta e a janelinha sai.
//!
//! A página (`app/public/inicio-desktop.html`) só mostra; quem conduz é o Rust, com o estado de `atualizacao.rs`.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::utils::config::Color;
use tauri::{
    AppHandle, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tokio::sync::{Notify, watch};

use crate::atualizacao;
use crate::capa;
use crate::erro::ErroDesktop;
use crate::janelas::LABEL_JANELA_PRINCIPAL;
use crate::painel;
use crate::sistema::{self, EstadoSistema};

pub const LABEL_JANELA_INICIO: &str = "inicio";
pub(crate) const LARGURA: f64 = 300.0;
pub(crate) const ALTURA: f64 = 340.0;
/// O mesmo fundo da página e da principal: nada pisca antes da primeira pintura.
const FUNDO: Color = Color(0x0A, 0x0A, 0x0A, 0xFF);
/// Passou disto depois da decisão sem a principal avisar que está pronta, ela aparece como estiver.
const PRAZO_DA_PRINCIPAL: Duration = Duration::from_secs(10);
/// Seguro para a página que nunca avisa: a capa fica por cima de tudo. Folgado, para não descobrir uma janela em branco.
const PRAZO_DA_CAPA: Duration = Duration::from_secs(30);
/// Do aviso da página até o quadro chegar à tela.
const FOLGA_DO_DESENHO: Duration = Duration::from_millis(50);
/// Logo depois de uma atualização, o WebView2 antigo ainda pode estar fechando e a criação falha: tenta de novo.
const TENTATIVAS_DA_PRINCIPAL: u32 = 5;
const ENTRE_TENTATIVAS: Duration = Duration::from_secs(1);
/// Sem encobrir (macOS), a principal pinta o primeiro quadro antes de a janelinha sair de cima.
const TROCA: Duration = Duration::from_millis(200);
/// A janelinha já fez a abertura: a principal pula a dela (`app/public/abertura-inicial.js`).
const SEM_ABERTURA: &str = "window.__semAbertura = true;";

pub struct EstadoInicio {
    principal_pronta: Notify,
    /// `true`: a busca de atualização decidiu abrir; só então a principal toca em conta.
    decidido: watch::Sender<bool>,
    /// A principal carregou encoberta: ao ser revelada já está desenhada.
    encoberta: AtomicBool,
}

impl Default for EstadoInicio {
    fn default() -> Self {
        Self {
            principal_pronta: Notify::new(),
            decidido: watch::channel(false).0,
            encoberta: AtomicBool::new(false),
        }
    }
}

/// Conta, banco e API só depois da decisão. O primeiro pedido da principal é o sinal de que ela carregou.
pub(crate) async fn aguardar_decisao(app: &AppHandle) {
    let Some(estado) = app.try_state::<EstadoInicio>() else {
        return;
    };
    let mut decidido = estado.decidido.subscribe();
    if !*decidido.borrow_and_update() {
        atualizacao::principal_carregada(app);
        let _ = decidido.wait_for(|sim| *sim).await;
    }
}

pub(crate) fn decidido(app: &AppHandle) -> bool {
    app.try_state::<EstadoInicio>()
        .is_none_or(|estado| *estado.decidido.borrow())
}

/// Chamado no fim do `setup`, depois de `atualizacao::iniciar`.
pub fn iniciar(app: &AppHandle, capa: Option<capa::Lugar>) {
    app.manage(EstadoInicio::default());
    if abrir_janelinha(app, capa).is_err() {
        // Sem ela o aplicativo abre do mesmo jeito.
        capa::tirar(app);
        atualizacao::abrir_ja(app);
    } else if capa.is_some() {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(PRAZO_DA_CAPA).await;
            capa::tirar(&app);
        });
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // Ao lado da busca, e não depois dela.
        let criacao = tauri::async_runtime::spawn(criar_com_tentativas(app.clone()));
        if !atualizacao::preparar_abertura(&app).await {
            return;
        }
        let falha = match criacao.await {
            Ok(Ok(())) => None,
            Ok(Err(erro)) => Some(erro.to_string()),
            Err(erro) => Some(erro.to_string()),
        };
        if let Some(erro) = falha {
            // Nunca fechar sem dizer nada, nem com a capa por cima do aviso.
            capa::tirar(&app);
            app.dialog()
                .message(format!(
                    "Não foi possível abrir o Overtraining. Abra de novo ou reinicie o computador.\n\nDetalhe: {erro}"
                ))
                .title("Overtraining")
                .kind(MessageDialogKind::Error)
                .blocking_show();
            app.exit(1);
            return;
        }
        let estado = app.state::<EstadoInicio>();
        estado.decidido.send_replace(true);
        let _ = tokio::time::timeout(PRAZO_DA_PRINCIPAL, estado.principal_pronta.notified()).await;
        revelar_principal(&app).await;
        painel::restaurar(&app);
    });
}

/// A janelinha e a capa só saem com a principal desenhada na tela.
async fn revelar_principal(app: &AppHandle) {
    let encoberta = app.state::<EstadoInicio>().encoberta.load(Ordering::SeqCst);
    if encoberta && let Some(principal) = app.get_webview_window(LABEL_JANELA_PRINCIPAL) {
        capa::encobrir(&principal, false);
        let _ = principal.set_skip_taskbar(false);
    }
    sistema::mostrar_janela_principal(app);
    if encoberta {
        capa::compor();
    } else {
        tokio::time::sleep(TROCA).await;
    }
    if let Some(janelinha) = app.get_webview_window(LABEL_JANELA_INICIO) {
        // `close()` seria a pessoa fechando, que encerra o aplicativo.
        let _ = janelinha.destroy();
    }
    capa::tirar(app);
}

/// Com a capa na tela, a janelinha nasce escondida e aparece por baixo dela, no mesmo lugar.
fn abrir_janelinha(app: &AppHandle, capa: Option<capa::Lugar>) -> tauri::Result<()> {
    let janela = WebviewWindowBuilder::new(
        app,
        LABEL_JANELA_INICIO,
        WebviewUrl::App("inicio-desktop.html".into()),
    )
    .title("Overtraining")
    .inner_size(LARGURA, ALTURA)
    .resizable(false)
    .maximizable(false)
    .minimizable(false)
    .decorations(false)
    .background_color(FUNDO)
    .center()
    .visible(capa.is_none())
    .build()?;
    if let Some(lugar) = capa {
        // A moldura invisível do Windows não conta: o que tem de coincidir é a área da página.
        let folga = janela
            .inner_position()
            .ok()
            .zip(janela.outer_position().ok())
            .map(|(dentro, fora)| (dentro.x - fora.x, dentro.y - fora.y))
            .unwrap_or_default();
        let _ = janela.set_size(lugar.tamanho);
        let _ = janela.set_position(PhysicalPosition::new(
            lugar.posicao.x - folga.0,
            lugar.posicao.y - folga.1,
        ));
        janela.show()?;
        let _ = janela.set_focus();
    }
    let app = app.clone();
    janela.on_window_event(move |evento| {
        if let WindowEvent::CloseRequested { api, .. } = evento {
            // Decidido abrir, a principal está a caminho: fechar a janelinha não encerra o aplicativo.
            if atualizacao::instalando(&app) || decidido(&app) {
                api.prevent_close();
                return;
            }
            app.state::<EstadoSistema>().marcar_encerramento();
            app.exit(0);
        }
    });
    Ok(())
}

async fn criar_com_tentativas(app: AppHandle) -> tauri::Result<()> {
    let mut tentativa = 1;
    loop {
        match criar_principal(&app) {
            Err(_) if tentativa < TENTATIVAS_DA_PRINCIPAL => {
                tentativa += 1;
                tokio::time::sleep(ENTRE_TENTATIVAS).await;
            }
            resultado => return resultado,
        }
    }
}

/// A da configuração, com `create: false` para não nascer antes da hora.
fn criar_principal(app: &AppHandle) -> tauri::Result<()> {
    let configuracao = app
        .config()
        .app
        .windows
        .iter()
        .find(|janela| janela.label == LABEL_JANELA_PRINCIPAL)
        .ok_or(tauri::Error::WindowNotFound)?;
    let janela = WebviewWindowBuilder::from_config(app, configuracao)?
        .initialization_script(SEM_ABERTURA)
        .build()?;
    sistema::ligar_janela_principal(&janela);
    // Escondida, o WebView2 não desenha e ela apareceria preta: fica "mostrada" e encoberta até estar pronta.
    if capa::encobrir(&janela, true) {
        app.state::<EstadoInicio>()
            .encoberta
            .store(true, Ordering::SeqCst);
        let _ = janela.set_skip_taskbar(true);
        let _ = janela.show();
        if let Some(janelinha) = app.get_webview_window(LABEL_JANELA_INICIO) {
            let _ = janelinha.set_focus();
        }
    }
    Ok(())
}

/// O label vem do Tauri, nunca do JavaScript.
fn so_da_janela(janela: &WebviewWindow, label: &str) -> Result<(), ErroDesktop> {
    if janela.label() != label {
        return Err(ErroDesktop::NaoAutorizado(
            "Esta janela não comanda o início do aplicativo.".to_string(),
        ));
    }
    Ok(())
}

/// "Abrir agora": o download segue em segundo plano.
#[tauri::command]
pub fn inicio_abrir_agora(app: AppHandle, janela: WebviewWindow) -> Result<(), ErroDesktop> {
    so_da_janela(&janela, LABEL_JANELA_INICIO)?;
    atualizacao::abrir_ja(&app);
    Ok(())
}

/// A janelinha desenhou o primeiro quadro: a capa nativa que estava na frente dela sai.
#[tauri::command]
pub async fn inicio_primeiro_desenho(
    app: AppHandle,
    janela: WebviewWindow,
) -> Result<(), ErroDesktop> {
    so_da_janela(&janela, LABEL_JANELA_INICIO)?;
    tokio::time::sleep(FOLGA_DO_DESENHO).await;
    capa::tirar(&app);
    Ok(())
}

/// A principal terminou de carregar. Só vale enquanto se espera por ela: recarregar a página depois não a traz da bandeja.
#[tauri::command]
pub fn inicio_principal_pronta(
    janela: WebviewWindow,
    estado: State<'_, EstadoInicio>,
) -> Result<(), ErroDesktop> {
    so_da_janela(&janela, LABEL_JANELA_PRINCIPAL)?;
    estado.principal_pronta.notify_one();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// O `windows` da homologação substitui o da configuração base inteiro: os dois precisam segurar a principal.
    #[test]
    fn a_principal_nao_nasce_sozinha_em_nenhuma_configuracao() {
        for texto in [
            include_str!("../tauri.conf.json"),
            include_str!("../tauri.homolog.conf.json"),
        ] {
            let configuracao: serde_json::Value = serde_json::from_str(texto).expect("JSON válido");
            let janelas = configuracao["app"]["windows"]
                .as_array()
                .expect("lista de janelas");
            assert_eq!(janelas.len(), 1);
            assert_eq!(janelas[0]["label"], LABEL_JANELA_PRINCIPAL);
            assert_eq!(janelas[0]["create"], false);
            assert_eq!(janelas[0]["visible"], false);
        }
    }

    #[test]
    fn a_janelinha_so_escuta_eventos() {
        let capacidade: serde_json::Value =
            serde_json::from_str(include_str!("../capabilities/inicio.json")).expect("JSON válido");
        assert_eq!(
            capacidade["windows"],
            serde_json::json!([LABEL_JANELA_INICIO])
        );
        assert_eq!(
            capacidade["permissions"],
            serde_json::json!(["core:event:allow-listen", "core:event:allow-unlisten"])
        );
    }
}
