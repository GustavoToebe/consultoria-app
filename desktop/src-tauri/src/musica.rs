//! Música do painel flutuante: o que está tocando em qualquer programa e os botões de voltar, tocar e avançar. Quem informa é
//! o próprio Windows (`GlobalSystemMediaTransportControlsSessionManager`), sem API nem login de serviço de música.
//!
//! O que a pessoa ouve vai só à janela do painel, na resposta do comando: nunca a log, erro, disco, diagnóstico, resumo do
//! painel ou janela principal. Por isso `Tocando` não tem `Debug`.
//!
//! No macOS não existe API pública equivalente: lá nada aparece.
#![cfg_attr(not(windows), allow(dead_code))]

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, WebviewWindow};

use crate::erro::ErroDesktop;
use crate::painel::{LABEL_PAINEL, quer_musica, so_da};

/// Título e artista vêm de fora: o bastante para a linha do painel.
const TEXTO_MAXIMO: usize = 200;
/// Programa travado não segura a leitura nem o botão.
const PRAZO: Duration = Duration::from_secs(3);

/// O espelho de `MusicaDoPainel` (`dominio/painelFlutuante`).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tocando {
    titulo: String,
    artista: String,
    /// Vazio quando não dá para reconhecer.
    programa: String,
    /// Falso = em pausa.
    tocando: bool,
    /// O que o programa aceita agora.
    pode_alternar: bool,
    pode_voltar: bool,
    pode_avancar: bool,
}

/// Tocar e pausar separados, e não "alternar": vale o que a pessoa viu no botão.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AcaoDaMusica {
    Tocar,
    Pausar,
    Voltar,
    Avancar,
}

fn limitar(texto: &str) -> String {
    texto.trim().chars().take(TEXTO_MAXIMO).collect()
}

/// O Windows dá o identificador do programa, não o nome: "Spotify.exe", "MSEdge", "Editora.Programa_hash!App".
fn nome_do_programa(identificador: &str) -> String {
    const CONHECIDOS: [(&str, &str); 11] = [
        ("overtraining", "Overtraining"),
        ("spotify", "Spotify"),
        ("msedge", "Microsoft Edge"),
        ("microsoftedge", "Microsoft Edge"),
        ("chrome", "Google Chrome"),
        ("firefox", "Firefox"),
        // O Firefox instalado no lugar padrão.
        ("308046b0af4a39cb", "Firefox"),
        ("brave", "Brave"),
        ("opera", "Opera"),
        ("applemusic", "Apple Music"),
        ("zunemusic", "Reprodutor Multimídia"),
    ];
    let minusculo = identificador.to_lowercase();
    if let Some((_, nome)) = CONHECIDOS
        .iter()
        .find(|(parte, _)| minusculo.contains(*parte))
    {
        return (*nome).to_string();
    }
    // De "pasta\programa.exe" fica "programa". O resto é código, que não ajuda quem lê.
    let arquivo = identificador.rsplit(['\\', '/']).next().unwrap_or_default();
    match arquivo.rsplit_once('.') {
        Some((nome, extensao)) if extensao.eq_ignore_ascii_case("exe") => limitar(nome),
        _ => String::new(),
    }
}

/// O que o painel mostra; só lê com a preferência ligada e a sessão em pé (`quer_musica`).
#[tauri::command]
pub async fn musica_ler(
    app: AppHandle,
    janela: WebviewWindow,
) -> Result<Option<Tocando>, ErroDesktop> {
    so_da(&janela, LABEL_PAINEL)?;
    if !quer_musica(&app) {
        return Ok(None);
    }
    // Fora da thread da janela: a resposta depende do outro programa.
    Ok(tauri::async_runtime::spawn_blocking(sistema::ler)
        .await
        .ok()
        .flatten())
}

#[tauri::command]
pub async fn musica_agir(
    app: AppHandle,
    janela: WebviewWindow,
    acao: AcaoDaMusica,
) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_PAINEL)?;
    let aceitou = quer_musica(&app)
        && tauri::async_runtime::spawn_blocking(move || sistema::agir(acao))
            .await
            .unwrap_or(false);
    aceitou
        .then_some(())
        .ok_or_else(|| ErroDesktop::PedidoDoPainel("O programa não aceitou.".to_string()))
}

#[cfg(windows)]
mod sistema {
    use std::sync::mpsc::{Sender, channel};

    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Sessao,
        GlobalSystemMediaTransportControlsSessionManager as Gerenciador,
        GlobalSystemMediaTransportControlsSessionMediaProperties as Faixa,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Situacao,
    };
    use windows::core::Result;

    use super::{AcaoDaMusica, PRAZO, Tocando, limitar, nome_do_programa};

    /// Espera a resposta do Windows até o prazo: o `join` da crate não tem limite. `pedir` devolve a operação, que fica viva
    /// enquanto se espera.
    fn no_prazo<T: Send + 'static, O>(
        pedir: impl FnOnce(Sender<Result<T>>) -> Result<O>,
    ) -> Option<T> {
        let (envio, resposta) = channel();
        let _operacao = pedir(envio).ok()?;
        resposta.recv_timeout(PRAZO).ok()?.ok()
    }

    /// A sessão que o Windows considera a atual. Sem nenhuma ele devolve nulo, que aqui chega como erro.
    fn sessao() -> Option<Sessao> {
        let gerenciador: Gerenciador = no_prazo(|envio| {
            let operacao = Gerenciador::RequestAsync()?;
            operacao.when(move |resultado| {
                let _ = envio.send(resultado);
            })?;
            Ok(operacao)
        })?;
        gerenciador.GetCurrentSession().ok()
    }

    pub fn ler() -> Option<Tocando> {
        let sessao = sessao()?;
        let estado = sessao.GetPlaybackInfo().ok()?;
        let situacao = estado.PlaybackStatus().ok()?;
        // Em pausa continua, para dar como retomar; trocando de faixa também, para não piscar.
        if ![Situacao::Playing, Situacao::Paused, Situacao::Changing].contains(&situacao) {
            return None;
        }
        let tocando = situacao != Situacao::Paused;
        let controles = estado.Controls().ok()?;
        let faixa: Faixa = no_prazo(|envio| {
            let operacao = sessao.TryGetMediaPropertiesAsync()?;
            operacao.when(move |resultado| {
                let _ = envio.send(resultado);
            })?;
            Ok(operacao)
        })?;
        let alternar = if tocando {
            controles.IsPauseEnabled()
        } else {
            controles.IsPlayEnabled()
        };
        Some(Tocando {
            titulo: limitar(&faixa.Title().unwrap_or_default().to_string_lossy()),
            artista: limitar(&faixa.Artist().unwrap_or_default().to_string_lossy()),
            programa: nome_do_programa(
                &sessao
                    .SourceAppUserModelId()
                    .unwrap_or_default()
                    .to_string_lossy(),
            ),
            tocando,
            pode_alternar: alternar.unwrap_or(false),
            pode_voltar: controles.IsPreviousEnabled().unwrap_or(false),
            pode_avancar: controles.IsNextEnabled().unwrap_or(false),
        })
    }

    /// Falso quando o programa recusa, demora ou já fechou.
    pub fn agir(acao: AcaoDaMusica) -> bool {
        let Some(sessao) = sessao() else {
            return false;
        };
        no_prazo(|envio| {
            let operacao = match acao {
                AcaoDaMusica::Tocar => sessao.TryPlayAsync(),
                AcaoDaMusica::Pausar => sessao.TryPauseAsync(),
                AcaoDaMusica::Voltar => sessao.TrySkipPreviousAsync(),
                AcaoDaMusica::Avancar => sessao.TrySkipNextAsync(),
            }?;
            operacao.when(move |resultado| {
                let _ = envio.send(resultado);
            })?;
            Ok(operacao)
        })
        .unwrap_or(false)
    }

    #[cfg(test)]
    mod tests {
        /// Depende do que está tocando na máquina: rodar à mão (`--ignored`). Não escreve o que a pessoa ouve.
        #[test]
        #[ignore = "lê o que está tocando na máquina"]
        fn o_windows_responde_a_leitura() {
            println!("há algo tocando ou em pausa: {}", super::ler().is_some());
        }
    }
}

#[cfg(not(windows))]
mod sistema {
    use super::{AcaoDaMusica, Tocando};

    pub fn ler() -> Option<Tocando> {
        None
    }
    pub fn agir(_: AcaoDaMusica) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn o_nome_do_programa_nunca_e_o_codigo_do_windows() {
        for (identificador, nome) in [
            ("Spotify.exe", "Spotify"),
            ("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "Spotify"),
            ("Chrome", "Google Chrome"),
            ("Chrome.UserData.Profile1", "Google Chrome"),
            ("MSEdge", "Microsoft Edge"),
            ("308046B0AF4A39CB", "Firefox"),
            ("app.overtraining.desktop", "Overtraining"),
            ("C:\\Programas\\Deezer.EXE", "Deezer"),
            ("Editora.Tocador_8wekyb3d8bbwe!App", ""),
            ("F0DC299D809B9700", ""),
            ("", ""),
        ] {
            assert!(nome_do_programa(identificador) == nome, "{identificador}");
        }
    }

    #[test]
    fn texto_de_fora_tem_limite_em_letras() {
        assert_eq!(limitar("  Canção fictícia "), "Canção fictícia");
        assert_eq!(limitar(&"ã".repeat(500)).chars().count(), TEXTO_MAXIMO);
    }

    #[test]
    fn o_retrato_e_as_acoes_sao_os_que_a_tela_conhece() {
        let tocando = Tocando {
            titulo: "Canção fictícia".into(),
            artista: "Banda Fictícia".into(),
            programa: "Spotify".into(),
            tocando: true,
            pode_alternar: true,
            pode_voltar: false,
            pode_avancar: true,
        };
        assert_eq!(
            serde_json::to_value(tocando).unwrap(),
            json!({
                "titulo": "Canção fictícia", "artista": "Banda Fictícia", "programa": "Spotify",
                "tocando": true, "podeAlternar": true, "podeVoltar": false, "podeAvancar": true
            })
        );
        let ler = |valor: &str| serde_json::from_value::<AcaoDaMusica>(json!(valor));
        assert_eq!(ler("AVANCAR").unwrap(), AcaoDaMusica::Avancar);
        assert!(ler("PARAR").is_err());
    }
}
