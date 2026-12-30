//! Janela de início: aparece primeiro, procura (e instala) a versão nova e só então cria a principal, que nasce escondida e
//! aparece pronta. Enquanto ela decide não há conta, banco nem edição abertos: a instalação não tem o que perder.
//!
//! A página (`app/public/inicio-desktop.html`) só mostra; quem conduz é o Rust, com o estado de `atualizacao.rs`.

use std::time::Duration;

use tauri::utils::config::Color;
use tauri::{
    AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tokio::sync::Notify;

use crate::atualizacao;
use crate::erro::ErroDesktop;
use crate::janelas::LABEL_JANELA_PRINCIPAL;
use crate::sistema::{self, EstadoSistema};

pub const LABEL_JANELA_INICIO: &str = "inicio";
const LARGURA: f64 = 300.0;
const ALTURA: f64 = 340.0;
/// O mesmo fundo da página e da principal: nada pisca antes da primeira pintura.
const FUNDO: Color = Color(0x0A, 0x0A, 0x0A, 0xFF);
/// Passou disto sem a principal avisar que está pronta, ela aparece como estiver.
const PRAZO_DA_PRINCIPAL: Duration = Duration::from_secs(10);
/// Logo depois de uma atualização, o WebView2 antigo ainda pode estar fechando e a criação falha: tenta de novo.
const TENTATIVAS_DA_PRINCIPAL: u32 = 5;
const ENTRE_TENTATIVAS: Duration = Duration::from_secs(1);
/// A principal pinta o primeiro quadro antes de a janelinha sair de cima.
const TROCA: Duration = Duration::from_millis(200);
/// A janelinha já fez a abertura: a principal pula a dela (`app/public/abertura-inicial.js`).
const SEM_ABERTURA: &str = "window.__semAbertura = true;";

#[derive(Default)]
pub struct EstadoInicio {
    principal_pronta: Notify,
}

/// Chamado no fim do `setup`, depois de `atualizacao::iniciar`.
pub fn iniciar(app: &AppHandle) {
    app.manage(EstadoInicio::default());
    if abrir_janelinha(app).is_err() {
        // Sem ela o aplicativo abre do mesmo jeito.
        atualizacao::abrir_ja(app);
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if !atualizacao::preparar_abertura(&app).await {
            return;
        }
        let mut tentativa = 1;
        while let Err(erro) = criar_principal(&app) {
            if tentativa == TENTATIVAS_DA_PRINCIPAL {
                // Nunca fechar sem dizer nada.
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
            tentativa += 1;
            tokio::time::sleep(ENTRE_TENTATIVAS).await;
        }
        let estado = app.state::<EstadoInicio>();
        let _ = tokio::time::timeout(PRAZO_DA_PRINCIPAL, estado.principal_pronta.notified()).await;
        sistema::mostrar_janela_principal(&app);
        if let Some(janelinha) = app.get_webview_window(LABEL_JANELA_INICIO) {
            tokio::time::sleep(TROCA).await;
            // `close()` seria a pessoa fechando, que encerra o aplicativo.
            let _ = janelinha.destroy();
        }
    });
}

fn abrir_janelinha(app: &AppHandle) -> tauri::Result<()> {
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
    .build()?;
    let app = app.clone();
    janela.on_window_event(move |evento| {
        if let WindowEvent::CloseRequested { api, .. } = evento {
            // Com a principal já criada (escondida, renovando a sessão), fechar a janelinha não encerra o aplicativo.
            if atualizacao::instalando(&app)
                || app.get_webview_window(LABEL_JANELA_PRINCIPAL).is_some()
            {
                api.prevent_close();
                return;
            }
            app.state::<EstadoSistema>().marcar_encerramento();
            app.exit(0);
        }
    });
    Ok(())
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
