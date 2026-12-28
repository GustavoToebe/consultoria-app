//! Desafio "não sou robô" (Cloudflare Turnstile) do Desktop.
//!
//! A origem do aplicativo (`tauri.localhost`) não é aceita pelo widget, então ele abre numa janela própria, com uma página do
//! site como página principal. A janela não tem capability (nenhum comando responde a ela), só navega no que o desafio
//! precisa, e o token sai no fragmento de um endereço interceptado aqui. O fragmento nunca viaja em pedido HTTP (o WebView2 pode
//! chegar a pedir o caminho, sem ele) e o token nunca vai a log.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use tauri::webview::NewWindowResponse;
use tauri::{
    AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tokio::sync::mpsc;
use url::Url;

use crate::config::ConfigDesktop;
use crate::erro::ErroDesktop;
use crate::janelas::LABEL_JANELA_PRINCIPAL;

/// Nenhuma capability pode casar com este prefixo (`capabilities/*.json`).
pub const PREFIXO_LABEL_VERIFICACAO: &str = "verificacao-";
const CAMINHO_PAGINA: &str = "/verificacao-desktop.html";
const CAMINHO_SAIDA: &str = "/verificacao-desktop/concluido";
const HOST_DO_DESAFIO: &str = "challenges.cloudflare.com";
/// Mesmo limite do campo `turnstileToken` na API.
const TAMANHO_MAXIMO_TOKEN: usize = 2048;
const ESPERA_MAXIMA: Duration = Duration::from_secs(180);

#[derive(Debug, PartialEq, Eq)]
enum Destino {
    Permitir,
    Token(String),
    Bloquear,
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

/// Abre a janela do desafio e devolve o token como resposta do próprio comando: só quem chamou o recebe.
/// `async` porque criar janela em comando síncrono trava no Windows.
#[tauri::command]
pub async fn verificacao_humana_resolver(
    app: AppHandle,
    janela: WebviewWindow,
    config: State<'_, ConfigDesktop>,
    tema: String,
) -> Result<String, ErroDesktop> {
    if janela.label() != LABEL_JANELA_PRINCIPAL {
        return Err(ErroDesktop::NaoAutorizado(
            "A verificação só abre pela janela principal.".to_string(),
        ));
    }
    let pagina = url_da_pagina(&config.url_api, &tema)?;

    // Uma janela por vez: a anterior (tela que já saiu) fecha e o comando dela termina como não concluído.
    for (label, anterior) in app.webview_windows() {
        if label.starts_with(PREFIXO_LABEL_VERIFICACAO) {
            let _ = anterior.destroy();
        }
    }
    static SEQUENCIA: AtomicU64 = AtomicU64::new(0);
    let label = format!(
        "{PREFIXO_LABEL_VERIFICACAO}{}",
        SEQUENCIA.fetch_add(1, Ordering::Relaxed)
    );

    let falha_ao_abrir =
        |_| ErroDesktop::Interno("Não foi possível abrir a janela de verificação.".to_string());
    // `Some(token)` da navegação ou `None` da janela fechada; vale o que chegar primeiro.
    let (canal, mut resposta) = mpsc::channel::<Option<String>>(1);
    let canal_da_navegacao = canal.clone();
    let origem = pagina.clone();
    let nova = WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(pagina))
        .title("Overtraining: verificação de segurança")
        .inner_size(400.0, 360.0)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .center()
        .parent(&janela)
        .map_err(falha_ao_abrir)?
        .on_navigation(move |url| match destino_da_navegacao(&origem, url) {
            Destino::Permitir => true,
            Destino::Token(token) => {
                let _ = canal_da_navegacao.try_send(Some(token));
                false
            }
            Destino::Bloquear => false,
        })
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()
        .map_err(falha_ao_abrir)?;
    nova.on_window_event(move |evento| {
        if matches!(evento, WindowEvent::Destroyed) {
            let _ = canal.try_send(None);
        }
    });

    let desfecho = tokio::time::timeout(ESPERA_MAXIMA, resposta.recv()).await;
    let _ = nova.destroy();
    match desfecho {
        Ok(Some(Some(token))) => Ok(token),
        Ok(_) => Err(nao_concluida(
            "A janela de verificação foi fechada antes de terminar.",
        )),
        Err(_) => Err(nao_concluida("A verificação demorou demais.")),
    }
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
}
