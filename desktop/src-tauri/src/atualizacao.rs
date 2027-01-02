//! Atualização automática: verifica, baixa, coordena as janelas e instala. Comandos, eventos e estados seguem o contrato de
//! `docs/planos/overtraining-desktop-atualizacao.md`.
//!
//! No Windows `install()` encerra o processo com `exit(0)`: confirmação das janelas, backup e marcador terminam antes dele.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, ExitRequestApi, Manager, State, WebviewWindow};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::{Notify, mpsc};
use url::Url;

use crate::banco::EstadoBanco;
use crate::config::{AmbienteDesktop, ConfigDesktop};
use crate::erro::ErroDesktop;
use crate::inicio::LABEL_JANELA_INICIO;
use crate::janelas::LABEL_JANELA_PRINCIPAL;
use crate::painel::LABEL_PAINEL;
use crate::sessao::EstadoSessao;
use crate::sistema::{EstadoSistema, executando_fora_de_aplicativos};
use crate::verificacao::PREFIXO_LABEL_VERIFICACAO;

/// Emitido a cada mudança, com o mesmo corpo de `atualizacao_estado`.
pub const EVENTO_ESTADO: &str = "overtraining:atualizacao-estado";
/// Pede a cada janela que salve e responda com `atualizacao_janela_pronta`.
pub const EVENTO_PREPARAR: &str = "overtraining:atualizacao-preparar";
/// Antes de sair: a mesma pergunta, com a mesma resposta, sem bloquear a edição.
const EVENTO_SAIDA_PREPARAR: &str = "overtraining:saida-preparar";
/// `true`: a saída está demorando ("Fechando…"); `false`: não vai mais sair.
const EVENTO_SAIDA_FECHANDO: &str = "overtraining:saida-fechando";

const PRAZO_JANELAS: Duration = Duration::from_secs(10);
const PRAZOS_DA_SAIDA: PrazosDaSaida = PrazosDaSaida {
    demora: Duration::from_secs(1),
    janelas: PRAZO_JANELAS,
    // Janela escondida atrasa o relógio em até 1 s.
    segunda_rodada: Duration::from_secs(3),
};
/// Curto: as respostas "nada pendente" das janelas envelhecem enquanto se espera.
const PRAZO_RENOVACAO: Duration = Duration::from_secs(5);
/// O máximo que a janela de início espera pela busca (a principal carregada encerra a espera antes); o download, uma vez
/// começado, só a pessoa interrompe ("Abrir agora").
const PRAZO_DA_BUSCA_NO_INICIO: Duration = Duration::from_secs(6);
const INTERVALO_VERIFICACAO: Duration = Duration::from_secs(6 * 60 * 60);
/// Faltou rede na busca ou no download.
const INTERVALO_SEM_REDE: Duration = Duration::from_secs(10 * 60);
const PRAZO_CONEXAO: Duration = Duration::from_secs(15);
/// Silêncio máximo no meio de uma resposta; não limita a duração do download.
const PRAZO_LEITURA: Duration = Duration::from_secs(60);
const PASSO_DO_PROGRESSO: u64 = 256 * 1024;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Canal {
    #[default]
    Estavel,
    Piloto,
}

impl Canal {
    fn como_str(self) -> &'static str {
        match self {
            Self::Estavel => "estavel",
            Self::Piloto => "piloto",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Fase {
    #[default]
    Ociosa,
    Verificando,
    Baixando,
    Pronta,
    Preparando,
    Instalando,
    Erro,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CodigoErro {
    AtualizadorSemChave,
    VerificacaoFalhou,
    EnderecoRecusado,
    DownloadFalhou,
    AssinaturaInvalida,
    BackupFalhou,
    DadosSoNaMemoria,
    MarcadorFalhou,
    InstalacaoFalhou,
    AtualizacaoNaoConcluida,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct ErroAtualizacao {
    pub codigo: CodigoErro,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct Progresso {
    pub baixado: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<u64>,
}

/// Corpo de `atualizacao_estado` e do evento `overtraining:atualizacao-estado`.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Retrato {
    pub fase: Fase,
    pub versao_atual: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nova_versao: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notas: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progresso: Option<Progresso>,
    pub canal: Canal,
    pub instalar_ao_sair: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub erro: Option<ErroAtualizacao>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub adiada_por: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub versao_minima: Option<String>,
    /// A janela de início já decidiu: a principal está abrindo.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub abrindo: bool,
}

/// O que sobrevive ao reinício: `atualizacao.json` na pasta de dados do aplicativo, fora do banco da conta.
#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Preferencias {
    canal: Canal,
    instalar_ao_sair: bool,
    versao_esperada: Option<String>,
    versao_que_falhou: Option<String>,
    /// "Instalar ao sair" e "Iniciar com o sistema" já foram decididos neste computador: daí em diante vale a escolha da
    /// pessoa.
    padroes_aplicados: bool,
}

impl Preferencias {
    /// Primeira abertura neste computador: o que ajuda nasce ligado. Devolve se há o que ligar no sistema. Quem já usava o
    /// aplicativo fica como está: o arquivo antigo não diz se "desligado" foi escolha, e escolha não se desfaz.
    fn aplicar_padroes(&mut self, ja_usava: bool) -> bool {
        if self.padroes_aplicados || ja_usava {
            return false;
        }
        self.padroes_aplicados = true;
        self.instalar_ao_sair = true;
        true
    }
}

fn ler_preferencias(arquivo: &Path) -> Preferencias {
    fs::read(arquivo)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn gravar_preferencias(arquivo: &Path, preferencias: &Preferencias) -> std::io::Result<()> {
    if let Some(pasta) = arquivo.parent() {
        fs::create_dir_all(pasta)?;
    }
    let temporario = arquivo.with_extension("tmp");
    fs::write(&temporario, serde_json::to_vec(preferencias)?)?;
    fs::rename(temporario, arquivo)
}

/// Pacote já baixado e com a assinatura conferida.
struct Pacote {
    update: Update,
    bytes: Vec<u8>,
}

#[derive(Default)]
struct Interno {
    retrato: Retrato,
    /// Versão que a última instalação prometeu (o marcador).
    versao_esperada: Option<String>,
    /// Não terminou de instalar: a janela de início não tenta de novo sozinha, só a pessoa ou uma versão mais nova.
    versao_que_falhou: Option<String>,
    /// Vai e volta do arquivo sem mudar (`Preferencias`).
    padroes_aplicados: bool,
    /// A primeira busca deste início terminou.
    procurou: bool,
    /// A principal já carregou e está esperando: busca que não voltou segue por trás.
    principal_carregada: bool,
    /// Fica no retrato até o usuário dispensar ou tentar de novo, mesmo com a verificação seguinte dando certo.
    nao_concluida: bool,
    pacote: Option<Arc<Pacote>>,
    /// Só existe enquanto se espera as janelas; soltar cancela a espera.
    respostas: Option<mpsc::UnboundedSender<(String, u32)>>,
}

/// O que a janela de início faz agora.
#[derive(Debug, PartialEq)]
enum PassoDoInicio {
    Esperar,
    Instalar,
    Abrir,
}

impl Interno {
    /// `esgotou`: a busca passou do prazo.
    fn passo_do_inicio(&self, esgotou: bool) -> PassoDoInicio {
        let ja_falhou = self.retrato.nova_versao.is_some()
            && self.retrato.nova_versao == self.versao_que_falhou;
        if self.retrato.abrindo || self.nao_concluida || ja_falhou {
            return PassoDoInicio::Abrir;
        }
        match self.retrato.fase {
            Fase::Pronta => PassoDoInicio::Instalar,
            Fase::Baixando => PassoDoInicio::Esperar,
            Fase::Erro => PassoDoInicio::Abrir,
            _ if self.procurou || self.principal_carregada || esgotou => PassoDoInicio::Abrir,
            _ => PassoDoInicio::Esperar,
        }
    }

    fn intervalo_ate_a_proxima(&self) -> Duration {
        match self.retrato.erro {
            Some(ErroAtualizacao {
                codigo: CodigoErro::VerificacaoFalhou | CodigoErro::DownloadFalhou,
            }) => INTERVALO_SEM_REDE,
            _ => INTERVALO_VERIFICACAO,
        }
    }

    fn publicar(&self) -> Retrato {
        let mut retrato = self.retrato.clone();
        if retrato.erro.is_none() && self.nao_concluida {
            retrato.erro = Some(ErroAtualizacao {
                codigo: CodigoErro::AtualizacaoNaoConcluida,
            });
        }
        retrato
    }

    fn preferencias(&self) -> Preferencias {
        Preferencias {
            canal: self.retrato.canal,
            instalar_ao_sair: self.retrato.instalar_ao_sair,
            versao_esperada: self.versao_esperada.clone(),
            versao_que_falhou: self.versao_que_falhou.clone(),
            padroes_aplicados: self.padroes_aplicados,
        }
    }

    fn instalacao_em_curso(&self) -> bool {
        matches!(self.retrato.fase, Fase::Preparando | Fase::Instalando)
    }

    fn instala_ao_sair(&self) -> bool {
        self.retrato.instalar_ao_sair && self.pacote.is_some() && !self.instalacao_em_curso()
    }

    /// Resultado de verificação de outro canal, ou que chega durante a instalação, é descartado.
    fn aceita_resultado(&self, canal: Canal) -> bool {
        self.retrato.canal == canal && !self.instalacao_em_curso()
    }

    fn descartar_pacote(&mut self) {
        self.pacote = None;
        self.retrato.fase = Fase::Ociosa;
        self.retrato.nova_versao = None;
        self.retrato.notas = None;
        self.retrato.progresso = None;
        self.retrato.erro = None;
        self.retrato.adiada_por = None;
    }

    /// Falha ao verificar ou baixar nunca derruba uma atualização já pronta.
    fn falhar_verificacao(&mut self, canal: Canal, codigo: CodigoErro) {
        if self.aceita_resultado(canal) && self.pacote.is_none() {
            self.descartar_pacote();
            self.retrato.fase = Fase::Erro;
            self.retrato.erro = Some(ErroAtualizacao { codigo });
        }
    }

    fn adiar(&mut self) {
        if self.retrato.fase == Fase::Preparando {
            self.respostas = None;
        }
        if self.retrato.fase == Fase::Erro {
            self.retrato.fase = Fase::Ociosa;
        }
        self.retrato.erro = None;
        self.retrato.adiada_por = None;
        self.nao_concluida = false;
    }

    /// Fecha a espera das janelas; `false` se foi cancelada. Seguindo, já passa a `Instalando`: "Adiar" não vale mais.
    fn fechar_espera(&mut self) -> bool {
        let seguir = self.respostas.take().is_some();
        if seguir {
            self.retrato.fase = Fase::Instalando;
        }
        seguir
    }

    /// Se não der para gravar, o canal anterior e o pacote já baixado ficam.
    fn trocar_canal(
        &mut self,
        canal: Canal,
        gravar: impl FnOnce(&Self) -> std::io::Result<()>,
    ) -> std::io::Result<bool> {
        if self.retrato.canal == canal || self.instalacao_em_curso() {
            return Ok(false);
        }
        let anterior = std::mem::replace(&mut self.retrato.canal, canal);
        if let Err(erro) = gravar(self) {
            self.retrato.canal = anterior;
            return Err(erro);
        }
        self.descartar_pacote();
        Ok(true)
    }
}

pub struct EstadoAtualizacao {
    interno: Mutex<Interno>,
    /// Acorda a janela de início a cada mudança do estado.
    mudou: Notify,
    /// Uma verificação por vez.
    verificacao: tokio::sync::Mutex<()>,
    arquivo: PathBuf,
    /// `on_before_exit` já escondeu as janelas: se o instalador não abrir, o processo não tem como continuar.
    interface_desmontada: AtomicBool,
    saida_tratada: AtomicBool,
}

impl EstadoAtualizacao {
    fn travar(&self) -> MutexGuard<'_, Interno> {
        self.interno.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn gravar(&self, interno: &Interno) -> std::io::Result<()> {
        gravar_preferencias(&self.arquivo, &interno.preferencias())
    }
}

/// Altera o estado e avisa todas as janelas.
fn mudar<T>(app: &AppHandle, alterar: impl FnOnce(&mut Interno) -> T) -> T {
    let (saida, retrato) = {
        let estado = app.state::<EstadoAtualizacao>();
        let mut interno = estado.travar();
        let saida = alterar(&mut interno);
        estado.mudou.notify_one();
        (saida, interno.publicar())
    };
    let _ = app.emit(EVENTO_ESTADO, retrato);
    saida
}

fn retrato_atual(app: &AppHandle) -> Retrato {
    app.state::<EstadoAtualizacao>().travar().publicar()
}

// ---- Regras puras ----

/// O pacote tem de vir da origem e da pasta dos manifestos: em produção, `https://overtraining.app/downloads/desktop/`.
/// O redirecionamento para a hospedagem dos arquivos fica por conta do cliente HTTP (`https_only`) e da assinatura.
fn url_permitida(url: &Url, base: &Url) -> bool {
    url.origin() == base.origin()
        && url.username().is_empty()
        && url.password().is_none()
        && url
            .path()
            .starts_with(&format!("{}/", base.path().trim_end_matches('/')))
}

fn numeros(versao: &str) -> Option<[u64; 3]> {
    let mut partes = versao.trim().split('.').map(|parte| parte.parse().ok());
    let numeros = [partes.next()??, partes.next()??, partes.next()??];
    partes.next().is_none().then_some(numeros)
}

/// Valor que não é `X.Y.Z` é ignorado.
fn abaixo_da_minima(atual: &str, minima: &str) -> bool {
    matches!((numeros(atual), numeros(minima)), (Some(a), Some(m)) if a < m)
}

fn instalacao_nao_concluida(esperada: Option<&str>, atual: &str) -> bool {
    esperada.is_some_and(|esperada| esperada != atual)
}

/// Títulos das janelas sem resposta ou com alteração não salva. `janelas` são as abertas agora: `(label, título)`.
fn janelas_que_impedem(
    janelas: &[(String, String)],
    respostas: &HashMap<String, u32>,
) -> Vec<String> {
    janelas
        .iter()
        .filter(|(label, _)| respostas.get(label) != Some(&0))
        .map(|(_, titulo)| titulo.clone())
        .collect()
}

/// Títulos das janelas que disseram ter alteração não salva. Sem resposta não segura a saída: janela travada não pode
/// impedir de fechar o aplicativo.
fn janelas_com_pendencia(
    janelas: &[(String, String)],
    respostas: &HashMap<String, u32>,
) -> Vec<String> {
    janelas
        .iter()
        .filter(|(label, _)| respostas.get(label).is_some_and(|n| *n > 0))
        .map(|(_, titulo)| titulo.clone())
        .collect()
}

#[derive(Debug, PartialEq)]
enum Impedimento {
    Janelas(Vec<String>),
    Falha(CodigoErro),
}

/// Tudo o que precisa terminar antes de `install()`, nesta ordem. `preservar` devolve `false` quando há dado que só existe
/// na memória.
fn preparar_instalacao(
    impedem: Vec<String>,
    preservar: impl FnOnce() -> Result<bool, ErroDesktop>,
    marcar: impl FnOnce() -> std::io::Result<()>,
) -> Result<(), Impedimento> {
    if !impedem.is_empty() {
        return Err(Impedimento::Janelas(impedem));
    }
    match preservar() {
        Ok(true) => {}
        Ok(false) => return Err(Impedimento::Falha(CodigoErro::DadosSoNaMemoria)),
        Err(_) => return Err(Impedimento::Falha(CodigoErro::BackupFalhou)),
    }
    marcar().map_err(|_| Impedimento::Falha(CodigoErro::MarcadorFalhou))
}

// ---- Verificação e download ----

async fn buscar_versao_minima(url_api: &str) -> Result<Option<String>, reqwest::Error> {
    let corpo: serde_json::Value = reqwest::Client::builder()
        .use_rustls_tls()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(PRAZO_CONEXAO)
        .build()?
        .get(format!("{url_api}/publico/configuracao"))
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    Ok(corpo["desktopVersaoMinima"].as_str().map(str::to_string))
}

async fn atualizar_versao_minima(app: &AppHandle) {
    let url_api = app.state::<EstadoSessao>().api_url_atual();
    // Sem rede ou API antiga: fica o que já se sabia.
    let Ok(minima) = buscar_versao_minima(&url_api).await else {
        return;
    };
    let atual = app.package_info().version.to_string();
    mudar(app, |i| {
        i.retrato.versao_minima = minima.filter(|m| abaixo_da_minima(&atual, m));
    });
}

fn tem_chave_publica(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|plugin| plugin["pubkey"].as_str())
        .is_some_and(|chave| !chave.trim().is_empty())
}

/// Sem versão para este aplicativo não é erro: canal ainda vazio (o estável nasce assim; a hospedagem responde 404) ou
/// versão nova publicada sem pacote para este sistema (Windows sem o macOS).
// shortcut: o plugin junta todo status fora de 2xx em `ReleaseNotFound`, então um 5xx também passa por "sem novidade"; separar se atrapalhar.
fn versao_do_canal<T>(
    resultado: Result<Option<T>, tauri_plugin_updater::Error>,
) -> Result<Option<T>, CodigoErro> {
    match resultado {
        Err(
            tauri_plugin_updater::Error::ReleaseNotFound
            | tauri_plugin_updater::Error::TargetsNotFound(_),
        ) => Ok(None),
        outro => outro.map_err(|_| CodigoErro::VerificacaoFalhou),
    }
}

async fn verificar_canal(app: &AppHandle, canal: Canal) -> Result<(), CodigoErro> {
    // Build de desenvolvimento ou homologação sem endereço de teste: atualizador desligado.
    let Some(base) = app.state::<ConfigDesktop>().base_manifestos.clone() else {
        return Ok(());
    };
    if !tem_chave_publica(app) {
        return Err(CodigoErro::AtualizadorSemChave);
    }
    mudar(app, |i| {
        if i.aceita_resultado(canal) && i.pacote.is_none() {
            i.retrato.fase = Fase::Verificando;
            i.retrato.erro = None;
        }
    });

    let recusado = |_| CodigoErro::EnderecoRecusado;
    let manifesto =
        Url::parse(&format!("{base}/{}/latest.json", canal.como_str())).map_err(recusado)?;
    let base = Url::parse(&base).map_err(recusado)?;
    let so_https = base.scheme() == "https";
    let ao_sair = app.clone();
    let atualizador = app
        .updater_builder()
        .endpoints(vec![manifesto])
        .map_err(|_| CodigoErro::EnderecoRecusado)?
        .configure_client(move |cliente| {
            cliente
                .https_only(so_https)
                .connect_timeout(PRAZO_CONEXAO)
                .read_timeout(PRAZO_LEITURA)
        })
        // Substitui o gancho padrão do plugin, que é só o `cleanup_before_exit`.
        .on_before_exit(move || {
            ao_sair
                .state::<EstadoAtualizacao>()
                .interface_desmontada
                .store(true, Ordering::SeqCst);
            ao_sair.cleanup_before_exit();
        })
        .build()
        .map_err(|_| CodigoErro::VerificacaoFalhou)?;

    let encontrada = versao_do_canal(atualizador.check().await)?;
    let Some(update) = encontrada else {
        mudar(app, |i| {
            if i.aceita_resultado(canal) {
                i.descartar_pacote();
            }
        });
        return Ok(());
    };
    if !url_permitida(&update.download_url, &base) {
        return Err(CodigoErro::EnderecoRecusado);
    }

    // `None`: nada a baixar. `Some(true)`: não há outra pronta, então o download aparece na tela.
    let visivel = mudar(app, |i| {
        if !i.aceita_resultado(canal) {
            return None;
        }
        if i.pacote
            .as_ref()
            .is_some_and(|p| p.update.version == update.version)
        {
            i.retrato.fase = Fase::Pronta;
            i.retrato.erro = None;
            return None;
        }
        let visivel = i.pacote.is_none();
        if visivel {
            i.retrato.fase = Fase::Baixando;
            i.retrato.nova_versao = Some(update.version.clone());
            i.retrato.notas = update.body.clone();
            i.retrato.progresso = Some(Progresso {
                baixado: 0,
                total: None,
            });
        }
        Some(visivel)
    });
    let Some(visivel) = visivel else {
        return Ok(());
    };

    let (mut baixado, mut avisado) = (0_u64, 0_u64);
    let bytes = update
        .download(
            |bloco, total| {
                baixado += bloco as u64;
                if visivel && (baixado - avisado >= PASSO_DO_PROGRESSO || Some(baixado) == total) {
                    avisado = baixado;
                    mudar(app, |i| {
                        if i.aceita_resultado(canal) {
                            i.retrato.progresso = Some(Progresso { baixado, total });
                        }
                    });
                }
            },
            || {},
        )
        .await
        .map_err(|erro| match erro {
            tauri_plugin_updater::Error::Network(_) | tauri_plugin_updater::Error::Reqwest(_) => {
                CodigoErro::DownloadFalhou
            }
            _ => CodigoErro::AssinaturaInvalida,
        })?;

    mudar(app, |i| {
        if i.aceita_resultado(canal) {
            i.descartar_pacote();
            i.retrato.fase = Fase::Pronta;
            i.retrato.nova_versao = Some(update.version.clone());
            i.retrato.notas = update.body.clone();
            i.pacote = Some(Arc::new(Pacote { update, bytes }));
        }
    });
    Ok(())
}

async fn verificar(app: &AppHandle) {
    let estado = app.state::<EstadoAtualizacao>();
    let Ok(_vez) = estado.verificacao.try_lock() else {
        return;
    };
    // Ao lado, e não antes: a API lenta não segura a janela de início.
    let da_minima = app.clone();
    let minima =
        tauri::async_runtime::spawn(async move { atualizar_versao_minima(&da_minima).await });
    loop {
        let canal = estado.travar().retrato.canal;
        if let Err(codigo) = verificar_canal(app, canal).await {
            mudar(app, |i| i.falhar_verificacao(canal, codigo));
        }
        // Canal trocado no meio: repete no canal novo.
        if estado.travar().retrato.canal == canal {
            break;
        }
    }
    mudar(app, |i| i.procurou = true);
    let _ = minima.await;
}

// ---- Início do aplicativo ----

/// Conduz a janela de início: espera a busca e o download e instala sem perguntar. Volta quando é hora de abrir a
/// principal; `false`, o processo está saindo para instalar.
pub(crate) async fn preparar_abertura(app: &AppHandle) -> bool {
    let estado = app.state::<EstadoAtualizacao>();
    let prazo = tokio::time::Instant::now() + PRAZO_DA_BUSCA_NO_INICIO;
    let passo = loop {
        let esgotou = tokio::time::Instant::now() >= prazo;
        let passo = estado.travar().passo_do_inicio(esgotou);
        if passo != PassoDoInicio::Esperar {
            break passo;
        }
        let mudou = estado.mudou.notified();
        if esgotou {
            mudou.await;
        } else {
            let _ = tokio::time::timeout_at(prazo, mudou).await;
        }
    };
    if passo == PassoDoInicio::Instalar {
        instalar(app, true).await;
        if instalando(app) {
            return false;
        }
        mudar(app, |i| {
            i.versao_que_falhou = i.retrato.nova_versao.clone();
            let _ = estado.gravar(i);
        });
    }
    mudar(app, |i| i.retrato.abrindo = true);
    true
}

/// A principal pediu conta ou dado: carregou.
pub(crate) fn principal_carregada(app: &AppHandle) {
    let ja = app
        .state::<EstadoAtualizacao>()
        .travar()
        .principal_carregada;
    if !ja {
        mudar(app, |i| i.principal_carregada = true);
    }
}

/// "Abrir agora". Com a instalação em curso já não vale.
pub(crate) fn abrir_ja(app: &AppHandle) {
    mudar(app, |i| {
        i.retrato.abrindo |= !i.instalacao_em_curso();
    });
}

pub(crate) fn instalando(app: &AppHandle) -> bool {
    app.state::<EstadoAtualizacao>()
        .travar()
        .instalacao_em_curso()
}

// ---- Instalação ----

/// Janelas que precisam responder. A da verificação humana e a de início não têm edição e nunca responderiam; a principal
/// também não, antes da decisão do início: ainda está carregando, sem conta aberta.
fn janelas_abertas(app: &AppHandle) -> Vec<(String, String)> {
    let decidido = crate::inicio::decidido(app);
    app.webview_windows()
        .into_iter()
        .filter(|(label, _)| {
            label != LABEL_JANELA_INICIO
                && (decidido || label != LABEL_JANELA_PRINCIPAL)
                && label != LABEL_PAINEL
                && !label.starts_with(PREFIXO_LABEL_VERIFICACAO)
        })
        .map(|(label, janela)| {
            let titulo = janela.title().unwrap_or_else(|_| label.clone());
            (label, titulo)
        })
        .collect()
}

fn labels_abertos(app: &AppHandle) -> Vec<String> {
    janelas_abertas(app)
        .into_iter()
        .map(|(label, _)| label)
        .collect()
}

/// Junta respostas até cada janela de `esperadas` ter a sua ou o `prazo` vencer. `None` quando a espera foi cancelada.
async fn coletar_respostas(
    esperadas: impl Fn() -> Vec<String>,
    recebidas: &mut mpsc::UnboundedReceiver<(String, u32)>,
    respostas: &mut HashMap<String, u32>,
    prazo: tokio::time::Instant,
) -> Option<()> {
    while esperadas()
        .iter()
        .any(|label| !respostas.contains_key(label))
    {
        match tokio::time::timeout_at(prazo, recebidas.recv()).await {
            Ok(Some((label, pendencias))) => {
                respostas.insert(label, pendencias);
            }
            Ok(None) => return None,
            Err(_) => break,
        }
    }
    Some(())
}

#[derive(Clone, Copy)]
struct PrazosDaSaida {
    demora: Duration,
    janelas: Duration,
    segunda_rodada: Duration,
}

/// A pergunta da saída. Passando de `demora`, avisa e, no fim, pergunta de novo a quem já tinha respondido: o "nada
/// pendente" do começo da espera envelheceu. Quem respondeu e agora cala está ocupado (gravando) e segura a saída.
async fn conferir_saida(
    abertas: impl Fn() -> Vec<String>,
    recebidas: &mut mpsc::UnboundedReceiver<(String, u32)>,
    prazos: PrazosDaSaida,
    demorou: impl FnOnce(),
    perguntar_de_novo: impl FnOnce(),
) -> Option<HashMap<String, u32>> {
    let inicio = tokio::time::Instant::now();
    let mut respostas = HashMap::new();
    coletar_respostas(&abertas, recebidas, &mut respostas, inicio + prazos.demora).await?;
    if inicio.elapsed() < prazos.demora {
        return Some(respostas);
    }
    demorou();
    coletar_respostas(&abertas, recebidas, &mut respostas, inicio + prazos.janelas).await?;
    if respostas.values().any(|pendencias| *pendencias > 0) {
        return Some(respostas);
    }
    perguntar_de_novo();
    let mut novas = HashMap::new();
    coletar_respostas(
        || {
            let mut esperadas = abertas();
            esperadas.retain(|label| respostas.contains_key(label));
            esperadas
        },
        recebidas,
        &mut novas,
        tokio::time::Instant::now() + prazos.segunda_rodada,
    )
    .await?;
    for pendencias in respostas.values_mut() {
        *pendencias = 1;
    }
    respostas.extend(novas);
    Some(respostas)
}

/// Volta sem instalar quando não há pacote, já há instalação em curso ou algo impede. No Windows, instalando, não volta.
/// `reabrir` falso é o "instalar ao sair". Devolve os títulos das janelas que disseram ter alteração não salva.
async fn instalar(app: &AppHandle, reabrir: bool) -> Vec<String> {
    let (envio, mut recebidas) = mpsc::unbounded_channel();
    let pacote = mudar(app, |i| {
        if i.instalacao_em_curso() {
            return None;
        }
        let pacote = i.pacote.clone()?;
        i.retrato.fase = Fase::Preparando;
        i.retrato.erro = None;
        i.retrato.adiada_por = None;
        i.nao_concluida = false;
        i.respostas = Some(envio);
        Some(pacote)
    });
    let Some(pacote) = pacote else {
        return Vec::new();
    };
    let _ = app.emit(EVENTO_PREPARAR, ());

    let mut respostas = HashMap::new();
    let prazo = tokio::time::Instant::now() + PRAZO_JANELAS;
    let respostas = coletar_respostas(
        || labels_abertos(app),
        &mut recebidas,
        &mut respostas,
        prazo,
    )
    .await
    .map(|()| respostas);
    // `install()` encerra o processo: uma renovação cortada no meio deixaria no cofre um refresh já usado. Só depois das
    // janelas, que podem precisar renovar para salvar.
    let sessao = app.state::<EstadoSessao>();
    let trava = match respostas {
        Some(_) => sessao.segurar_renovacao(PRAZO_RENOVACAO).await,
        None => None,
    };
    let seguir = mudar(app, |i| i.fechar_espera());
    let Some(respostas) = respostas.filter(|_| seguir) else {
        mudar(app, |i| i.retrato.fase = Fase::Pronta);
        return Vec::new();
    };
    let Some(trava) = trava else {
        mudar(app, |i| {
            i.retrato.fase = Fase::Pronta;
            i.retrato.erro = Some(ErroAtualizacao {
                codigo: CodigoErro::InstalacaoFalhou,
            });
        });
        return Vec::new();
    };

    let estado = app.state::<EstadoAtualizacao>();
    let abertas = janelas_abertas(app);
    let preparo = preparar_instalacao(
        janelas_que_impedem(&abertas, &respostas),
        || app.state::<EstadoBanco>().preservar_para_atualizacao(),
        || {
            let mut interno = estado.travar();
            interno.versao_esperada = Some(pacote.update.version.clone());
            estado.gravar(&interno)
        },
    );
    if let Err(impedimento) = preparo {
        mudar(app, |i| {
            i.versao_esperada = None;
            i.retrato.fase = Fase::Pronta;
            match impedimento {
                Impedimento::Janelas(titulos) => i.retrato.adiada_por = Some(titulos),
                Impedimento::Falha(codigo) => i.retrato.erro = Some(ErroAtualizacao { codigo }),
            }
        });
        return janelas_com_pendencia(&abertas, &respostas);
    }

    let resultado = pacote
        .update
        .clone()
        .restart_after_install(reabrir)
        .install(&pacote.bytes);
    // Daqui em diante só fora do Windows, ou quando o instalador não abriu. Com a interface desmontada, o marcador fica e a
    // próxima abertura avisa que a atualização não foi concluída.
    if resultado.is_ok() || estado.interface_desmontada.load(Ordering::SeqCst) {
        // O processo vai sair: nenhuma renovação começa até lá.
        std::mem::forget(trava);
        if reabrir {
            app.request_restart();
        } else {
            app.exit(0);
        }
        return Vec::new();
    }
    mudar(app, |i| {
        i.versao_esperada = None;
        let _ = estado.gravar(i);
        i.retrato.fase = Fase::Pronta;
        i.retrato.erro = Some(ErroAtualizacao {
            codigo: CodigoErro::InstalacaoFalhou,
        });
    });
    Vec::new()
}

/// "Sair do Overtraining", pelo menu ou pela bandeja. Pergunta antes a todas as janelas: com alteração não salva em
/// alguma, não sai e devolve os títulos; vazio, o processo está saindo (instalando antes, se for "instalar ao sair").
pub async fn sair(app: &AppHandle) -> Vec<String> {
    let estado = app.state::<EstadoAtualizacao>();
    let (envio, mut recebidas) = mpsc::unbounded_channel();
    {
        let mut interno = estado.travar();
        // Instalando, ou outra saída ainda conferindo: quem já está em curso decide.
        if interno.instalacao_em_curso() || interno.respostas.is_some() {
            return Vec::new();
        }
        interno.respostas = Some(envio);
    }
    let perguntar = || {
        let _ = app.emit(EVENTO_SAIDA_PREPARAR, ());
    };
    let fechando = |sim: bool| {
        let _ = app.emit(EVENTO_SAIDA_FECHANDO, sim);
    };
    perguntar();
    let conferencia = conferir_saida(
        || labels_abertos(app),
        &mut recebidas,
        PRAZOS_DA_SAIDA,
        || fechando(true),
        perguntar,
    );
    let Some(respostas) = conferencia.await else {
        fechando(false);
        return Vec::new();
    };
    estado.travar().respostas = None;
    let abertas = janelas_abertas(app);
    let impedem = janelas_com_pendencia(&abertas, &respostas);
    if !impedem.is_empty() {
        fechando(false);
        return impedem;
    }
    estado.saida_tratada.store(true, Ordering::SeqCst);
    // Aqui, e não em `ao_pedir_saida`: a janela que pediu a saída ainda está respondendo como confirmada. Com janela
    // muda a instalação seria recusada depois de mais uma espera: sai sem instalar.
    if estado.travar().instala_ao_sair() && janelas_que_impedem(&abertas, &respostas).is_empty() {
        // A instalação mostra o próprio bloqueio.
        fechando(false);
        let impedem = instalar(app, false).await;
        if !impedem.is_empty() {
            estado.saida_tratada.store(false, Ordering::SeqCst);
            return impedem;
        }
    }
    app.state::<EstadoSistema>().marcar_encerramento();
    app.exit(0);
    Vec::new()
}

/// "Instalar ao sair" para as saídas que não passam por `sair`: segura uma única vez e instala sem reabrir. Com
/// alteração não salva em alguma janela, a saída é cancelada; qualquer outro impedimento sai como pedido.
pub fn ao_pedir_saida(app: &AppHandle, codigo: Option<i32>, api: &ExitRequestApi) {
    if codigo == Some(tauri::RESTART_EXIT_CODE) {
        return;
    }
    let Some(estado) = app.try_state::<EstadoAtualizacao>() else {
        return;
    };
    if !estado.travar().instala_ao_sair() {
        return;
    }
    if estado.saida_tratada.swap(true, Ordering::SeqCst) {
        return;
    }
    api.prevent_exit();
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if instalar(&app, false).await.is_empty() {
            app.exit(codigo.unwrap_or(0));
        } else if let Some(estado) = app.try_state::<EstadoAtualizacao>() {
            estado.saida_tratada.store(false, Ordering::SeqCst);
        }
    });
}

/// Lê preferências e marcador e agenda as verificações. Chamado no `setup`, depois da configuração e da sessão.
pub fn iniciar(app: &AppHandle) -> Result<(), ErroDesktop> {
    let arquivo = app
        .path()
        .app_local_data_dir()
        .map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível localizar o diretório de dados do aplicativo.".to_string(),
            )
        })?
        .join("atualizacao.json");
    let ja_usava = arquivo.exists();
    let mut preferencias = ler_preferencias(&arquivo);
    // Em desenvolvimento e homologação não: ligaria o executável da pasta de compilação junto com o Windows. No Mac, fora de
    // Aplicativos, fica para quando o aplicativo estiver no lugar: o caminho registrado deixaria de existir.
    let mudou_padroes = app.state::<ConfigDesktop>().ambiente == AmbienteDesktop::Producao
        && !executando_fora_de_aplicativos()
        && preferencias.aplicar_padroes(ja_usava);
    if mudou_padroes {
        // Política da empresa ou antivírus pode recusar: o interruptor aparece desligado e a pessoa tenta por ele.
        let _ = app.autolaunch().enable();
    }
    let versao_atual = app.package_info().version.to_string();
    let nao_concluida =
        instalacao_nao_concluida(preferencias.versao_esperada.as_deref(), &versao_atual);
    let interno = Interno {
        retrato: Retrato {
            fase: if nao_concluida {
                Fase::Erro
            } else {
                Fase::Ociosa
            },
            versao_atual,
            canal: preferencias.canal,
            instalar_ao_sair: preferencias.instalar_ao_sair,
            ..Retrato::default()
        },
        nao_concluida,
        versao_que_falhou: if nao_concluida {
            preferencias.versao_esperada.clone()
        } else {
            preferencias.versao_que_falhou
        },
        padroes_aplicados: preferencias.padroes_aplicados,
        ..Interno::default()
    };
    if mudou_padroes || preferencias.versao_esperada.is_some() {
        // O marcador da versão vale uma abertura.
        let _ = gravar_preferencias(&arquivo, &interno.preferencias());
    }
    app.manage(EstadoAtualizacao {
        interno: Mutex::new(interno),
        mudou: Notify::new(),
        verificacao: tokio::sync::Mutex::new(()),
        arquivo,
        interface_desmontada: AtomicBool::new(false),
        saida_tratada: AtomicBool::new(false),
    });

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            verificar(&app).await;
            let intervalo = app
                .state::<EstadoAtualizacao>()
                .travar()
                .intervalo_ate_a_proxima();
            tokio::time::sleep(intervalo).await;
        }
    });
    Ok(())
}

// ---- Comandos Tauri ----

/// Só a janela principal comanda o atualizador; o label vem do Tauri, nunca do JavaScript.
fn so_principal(janela: &WebviewWindow) -> Result<(), ErroDesktop> {
    if janela.label() != LABEL_JANELA_PRINCIPAL {
        return Err(ErroDesktop::NaoAutorizado(
            "A atualização é controlada pela janela principal.".to_string(),
        ));
    }
    Ok(())
}

/// A janela de início só lê.
#[tauri::command]
pub fn atualizacao_estado(app: AppHandle, janela: WebviewWindow) -> Result<Retrato, ErroDesktop> {
    if janela.label() != LABEL_JANELA_INICIO {
        so_principal(&janela)?;
    }
    Ok(retrato_atual(&app))
}

#[tauri::command]
pub async fn atualizacao_verificar(
    app: AppHandle,
    janela: WebviewWindow,
) -> Result<Retrato, ErroDesktop> {
    so_principal(&janela)?;
    verificar(&app).await;
    Ok(retrato_atual(&app))
}

#[tauri::command]
pub async fn atualizacao_instalar_agora(
    app: AppHandle,
    janela: WebviewWindow,
) -> Result<Retrato, ErroDesktop> {
    so_principal(&janela)?;
    instalar(&app, true).await;
    Ok(retrato_atual(&app))
}

#[tauri::command]
pub fn atualizacao_adiar(app: AppHandle, janela: WebviewWindow) -> Result<Retrato, ErroDesktop> {
    so_principal(&janela)?;
    mudar(&app, Interno::adiar);
    Ok(retrato_atual(&app))
}

#[tauri::command]
pub fn atualizacao_instalar_ao_sair(
    app: AppHandle,
    janela: WebviewWindow,
    estado: State<'_, EstadoAtualizacao>,
    ligado: bool,
) -> Result<Retrato, ErroDesktop> {
    so_principal(&janela)?;
    mudar(&app, |i| {
        i.retrato.instalar_ao_sair = ligado;
        estado.gravar(i)
    })
    .map_err(|_| ErroDesktop::Interno("Não foi possível guardar a preferência.".to_string()))?;
    Ok(retrato_atual(&app))
}

#[tauri::command]
pub fn atualizacao_definir_canal(
    app: AppHandle,
    janela: WebviewWindow,
    estado: State<'_, EstadoAtualizacao>,
    canal: Canal,
) -> Result<Retrato, ErroDesktop> {
    so_principal(&janela)?;
    let trocou = mudar(&app, |i| i.trocar_canal(canal, |i| estado.gravar(i)))
        .map_err(|_| ErroDesktop::Interno("Não foi possível guardar o canal.".to_string()))?;
    if trocou {
        let app = app.clone();
        tauri::async_runtime::spawn(async move { verificar(&app).await });
    }
    Ok(retrato_atual(&app))
}

/// `pendencias`: quantas alterações não salvas a janela ainda tem; `0` libera a instalação.
#[tauri::command]
pub fn atualizacao_janela_pronta(
    janela: WebviewWindow,
    estado: State<'_, EstadoAtualizacao>,
    pendencias: u32,
) {
    if let Some(respostas) = &estado.travar().respostas {
        let _ = respostas.send((janela.label().to_string(), pendencias));
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn canal_sem_versao_nao_e_erro_mas_rede_e() {
        use tauri_plugin_updater::Error;
        assert!(matches!(
            super::versao_do_canal::<()>(Err(Error::ReleaseNotFound)),
            Ok(None)
        ));
        assert!(matches!(
            super::versao_do_canal::<()>(Err(Error::TargetsNotFound(vec!["darwin-x86_64".into()]))),
            Ok(None)
        ));
        assert!(super::versao_do_canal::<()>(Err(Error::Network("fora do ar".into()))).is_err());
    }

    use super::*;
    use crate::config::URL_MANIFESTOS_PRODUCAO;

    fn url(texto: &str) -> Url {
        Url::parse(texto).expect("URL do teste deve ser válida")
    }

    #[test]
    fn configuracao_do_plugin_exige_versao_assinada_e_aponta_para_o_estavel() {
        let configuracao: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).expect("JSON válido");
        let plugin: tauri_plugin_updater::Config =
            serde_json::from_value(configuracao["plugins"]["updater"].clone())
                .expect("configuração do atualizador deve ser aceita pelo plugin");
        assert!(plugin.require_signed_version);
        assert!(!plugin.dangerous_insecure_transport_protocol);
        assert_eq!(
            plugin.endpoints[0].as_str(),
            format!("{URL_MANIFESTOS_PRODUCAO}/estavel/latest.json")
        );
    }

    #[test]
    fn recusa_pacote_fora_da_origem_e_da_pasta_dos_manifestos() {
        let base = url(URL_MANIFESTOS_PRODUCAO);
        assert!(url_permitida(
            &url("https://overtraining.app/downloads/desktop/v0.2.0/instalador.exe"),
            &base
        ));
        for recusada in [
            "http://overtraining.app/downloads/desktop/v0.2.0/instalador.exe",
            "https://overtraining.app.evil.example/downloads/desktop/instalador.exe",
            "https://overtraining.app:8443/downloads/desktop/instalador.exe",
            "https://usuario:senha@overtraining.app/downloads/desktop/instalador.exe",
            "https://overtraining.app/downloads/desktop/../outro.exe",
            "https://overtraining.app/downloads/desktop-falso/instalador.exe",
            "http://localhost:8099/downloads/desktop/instalador.exe",
        ] {
            assert!(!url_permitida(&url(recusada), &base), "aceitou {recusada}");
        }

        let teste = url("http://localhost:8099");
        assert!(url_permitida(
            &url("http://localhost:8099/v0.3.0/i.exe"),
            &teste
        ));
        assert!(!url_permitida(
            &url("http://localhost:8100/v0.3.0/i.exe"),
            &teste
        ));
    }

    #[test]
    fn janela_sem_resposta_ou_com_alteracao_nao_salva_adia() {
        let janelas = [
            ("main".to_string(), "Overtraining".to_string()),
            ("ovt-aux-1".to_string(), "Treino".to_string()),
            ("ovt-aux-2".to_string(), "Dieta".to_string()),
        ];
        let mut respostas = HashMap::from([("main".to_string(), 0), ("ovt-aux-1".to_string(), 2)]);
        assert_eq!(
            janelas_que_impedem(&janelas, &respostas),
            ["Treino", "Dieta"]
        );

        respostas.insert("ovt-aux-1".to_string(), 0);
        respostas.insert("ovt-aux-2".to_string(), 0);
        assert!(janelas_que_impedem(&janelas, &respostas).is_empty());
    }

    #[test]
    fn saida_so_e_segurada_por_janela_que_respondeu_ter_pendencia() {
        let janelas = [
            ("main".to_string(), "Overtraining".to_string()),
            ("ovt-aux-1".to_string(), "Treino".to_string()),
            ("ovt-aux-2".to_string(), "Dieta".to_string()),
        ];
        // A terceira não respondeu (travada): não impede fechar o aplicativo.
        let mut respostas = HashMap::from([("main".to_string(), 0), ("ovt-aux-1".to_string(), 2)]);
        assert_eq!(janelas_com_pendencia(&janelas, &respostas), ["Treino"]);

        respostas.insert("ovt-aux-1".to_string(), 0);
        assert!(janelas_com_pendencia(&janelas, &respostas).is_empty());
    }

    #[test]
    fn saida_demorada_pergunta_de_novo_a_quem_ja_respondeu() {
        let prazos = PrazosDaSaida {
            demora: Duration::from_millis(20),
            janelas: Duration::from_millis(60),
            segunda_rodada: Duration::from_millis(60),
        };
        // `segunda`: o que "a" responde quando perguntada de novo; "b" só responde se `b_na_hora`.
        let conferir = |b_na_hora: bool, segunda: Option<u32>| {
            let (envio, mut recebidas) = mpsc::unbounded_channel();
            envio.send(("a".to_string(), 0)).expect("canal aberto");
            if b_na_hora {
                envio.send(("b".to_string(), 0)).expect("canal aberto");
            }
            let mut demorou = false;
            let respostas = tauri::async_runtime::block_on(conferir_saida(
                || vec!["a".to_string(), "b".to_string()],
                &mut recebidas,
                prazos,
                || demorou = true,
                || {
                    if let Some(n) = segunda {
                        envio.send(("a".to_string(), n)).expect("canal aberto");
                    }
                },
            ))
            .expect("não cancelada");
            (demorou, respostas)
        };

        let (demorou, respostas) = conferir(true, Some(9));
        assert!(!demorou);
        assert_eq!(respostas["a"], 0, "resposta rápida não pergunta de novo");

        // "b" travada: vale o que "a" diz agora, e "b" continua sem segurar.
        let (demorou, respostas) = conferir(false, Some(2));
        assert!(demorou);
        assert_eq!(respostas, HashMap::from([("a".to_string(), 2)]));
        assert_eq!(conferir(false, Some(0)).1["a"], 0);
        // "a" calou na segunda: está ocupada.
        assert_eq!(conferir(false, None).1["a"], 1);
    }

    #[test]
    fn so_marca_a_versao_esperada_depois_das_janelas_e_do_backup() {
        let nao_chega = || -> std::io::Result<()> { panic!("não podia gravar o marcador") };
        assert_eq!(
            preparar_instalacao(
                vec!["Treino".to_string()],
                || panic!("não podia fazer backup"),
                nao_chega
            ),
            Err(Impedimento::Janelas(vec!["Treino".to_string()]))
        );
        assert_eq!(
            preparar_instalacao(
                Vec::new(),
                || Err(ErroDesktop::Interno("disco cheio".to_string())),
                nao_chega
            ),
            Err(Impedimento::Falha(CodigoErro::BackupFalhou))
        );
        assert_eq!(
            preparar_instalacao(Vec::new(), || Ok(false), nao_chega),
            Err(Impedimento::Falha(CodigoErro::DadosSoNaMemoria))
        );
        assert_eq!(
            preparar_instalacao(
                Vec::new(),
                || Ok(true),
                || Err(std::io::Error::other("sem escrita"))
            ),
            Err(Impedimento::Falha(CodigoErro::MarcadorFalhou))
        );
        assert_eq!(
            preparar_instalacao(Vec::new(), || Ok(true), || Ok(())),
            Ok(())
        );
    }

    #[test]
    fn marcador_divergente_avisa_e_preferencias_sobrevivem_ao_reinicio() {
        assert!(instalacao_nao_concluida(Some("0.3.0"), "0.2.0"));
        assert!(!instalacao_nao_concluida(Some("0.3.0"), "0.3.0"));
        assert!(!instalacao_nao_concluida(None, "0.3.0"));

        let pasta =
            std::env::temp_dir().join(format!("overtraining_atualizacao_{}", uuid::Uuid::new_v4()));
        let arquivo = pasta.join("atualizacao.json");
        assert_eq!(ler_preferencias(&arquivo).canal, Canal::Estavel);

        let preferencias = Preferencias {
            canal: Canal::Piloto,
            instalar_ao_sair: true,
            versao_esperada: Some("0.3.0".to_string()),
            versao_que_falhou: Some("0.3.0".to_string()),
            padroes_aplicados: true,
        };
        gravar_preferencias(&arquivo, &preferencias).expect("deve gravar");
        gravar_preferencias(&arquivo, &preferencias).expect("deve regravar por cima");
        assert_eq!(ler_preferencias(&arquivo), preferencias);

        fs::write(&arquivo, b"{ cortado").expect("deve corromper");
        assert_eq!(ler_preferencias(&arquivo), Preferencias::default());
        let _ = fs::remove_dir_all(pasta);
    }

    #[test]
    fn padroes_ligam_uma_vez_e_depois_vale_a_escolha() {
        let mut preferencias = Preferencias::default();
        assert!(preferencias.aplicar_padroes(false));
        assert!(preferencias.instalar_ao_sair);

        preferencias.instalar_ao_sair = false;
        assert!(!preferencias.aplicar_padroes(false));
        assert!(!preferencias.instalar_ao_sair);
    }

    #[test]
    fn quem_ja_usava_nao_tem_nada_religado() {
        let mut preferencias: Preferencias =
            serde_json::from_str(r#"{"canal":"piloto","instalarAoSair":false}"#)
                .expect("deve ler o arquivo antigo");
        assert!(!preferencias.aplicar_padroes(true));
        assert!(!preferencias.instalar_ao_sair);
        assert_eq!(preferencias.canal, Canal::Piloto);
    }

    #[test]
    fn compara_a_versao_minima_por_numero() {
        assert!(abaixo_da_minima("0.2.0", "0.10.0"));
        assert!(!abaixo_da_minima("0.10.0", "0.2.0"));
        assert!(!abaixo_da_minima("0.2.0", "0.2.0"));
        for invalida in ["", "0.3", "0.3.0.1", "0.3.0-beta", "nova"] {
            assert!(!abaixo_da_minima("0.2.0", invalida), "aceitou {invalida}");
        }
    }

    #[test]
    fn inicio_espera_instala_ou_abre() {
        let em = |fase, alterar: fn(&mut Interno)| {
            let mut interno = Interno::default();
            interno.retrato.fase = fase;
            alterar(&mut interno);
            (
                interno.passo_do_inicio(false),
                interno.passo_do_inicio(true),
            )
        };
        use PassoDoInicio::{Abrir, Esperar, Instalar};
        let nada = |_: &mut Interno| {};
        let nova = |i: &mut Interno| i.retrato.nova_versao = Some("0.3.0".to_string());

        // Busca lenta: espera até o prazo. Terminou sem novidade ou falhou (sem internet, assinatura recusada): abre já.
        assert_eq!(em(Fase::Ociosa, nada), (Esperar, Abrir));
        assert_eq!(em(Fase::Verificando, nada), (Esperar, Abrir));
        assert_eq!(em(Fase::Ociosa, |i| i.procurou = true), (Abrir, Abrir));
        assert_eq!(em(Fase::Erro, nada), (Abrir, Abrir));

        // O download não tem prazo; quem não quer esperar abre agora, e aí nem a pronta instala sozinha.
        assert_eq!(em(Fase::Baixando, nova), (Esperar, Esperar));
        assert_eq!(em(Fase::Pronta, nova), (Instalar, Instalar));
        for fase in [Fase::Baixando, Fase::Pronta] {
            assert_eq!(em(fase, |i| i.retrato.abrindo = true), (Abrir, Abrir));
        }
    }

    #[test]
    fn principal_carregada_nao_espera_a_busca_mas_espera_o_download() {
        let mut interno = Interno {
            principal_carregada: true,
            ..Interno::default()
        };
        for (fase, passo) in [
            (Fase::Ociosa, PassoDoInicio::Abrir),
            (Fase::Verificando, PassoDoInicio::Abrir),
            (Fase::Baixando, PassoDoInicio::Esperar),
            (Fase::Pronta, PassoDoInicio::Instalar),
        ] {
            interno.retrato.fase = fase;
            assert_eq!(interno.passo_do_inicio(false), passo, "{fase:?}");
        }
    }

    #[test]
    fn instalacao_que_falhou_nao_se_repete_sozinha() {
        // Na abertura seguinte à falha, e em todas as outras enquanto a versão do canal for a mesma.
        let mut interno = Interno {
            nao_concluida: true,
            ..Interno::default()
        };
        assert_eq!(interno.passo_do_inicio(false), PassoDoInicio::Abrir);

        interno.nao_concluida = false;
        interno.versao_que_falhou = Some("0.3.0".to_string());
        assert_eq!(interno.passo_do_inicio(false), PassoDoInicio::Esperar);
        for (versao, passo) in [
            ("0.3.0", PassoDoInicio::Abrir),
            ("0.3.1", PassoDoInicio::Instalar),
        ] {
            interno.retrato.fase = Fase::Pronta;
            interno.retrato.nova_versao = Some(versao.to_string());
            assert_eq!(interno.passo_do_inicio(false), passo, "{versao}");
        }
    }

    #[test]
    fn sem_rede_tenta_de_novo_logo() {
        let mut interno = Interno::default();
        assert_eq!(interno.intervalo_ate_a_proxima(), INTERVALO_VERIFICACAO);
        for (codigo, intervalo) in [
            (CodigoErro::VerificacaoFalhou, INTERVALO_SEM_REDE),
            (CodigoErro::DownloadFalhou, INTERVALO_SEM_REDE),
            (CodigoErro::AssinaturaInvalida, INTERVALO_VERIFICACAO),
        ] {
            interno.falhar_verificacao(Canal::Estavel, codigo);
            assert_eq!(interno.intervalo_ate_a_proxima(), intervalo);
        }
    }

    #[test]
    fn adiar_cancela_a_espera_mas_nao_a_instalacao() {
        let esperando = || {
            let mut interno = Interno {
                respostas: Some(mpsc::unbounded_channel().0),
                ..Interno::default()
            };
            interno.retrato.fase = Fase::Preparando;
            interno
        };

        let mut interno = esperando();
        interno.adiar();
        assert!(!interno.fechar_espera());
        assert_eq!(interno.retrato.fase, Fase::Preparando);

        let mut interno = esperando();
        assert!(interno.fechar_espera());
        interno.adiar();
        assert_eq!(interno.retrato.fase, Fase::Instalando);
    }

    #[test]
    fn canal_que_nao_grava_volta_ao_anterior() {
        let mut interno = Interno::default();
        interno.retrato.fase = Fase::Pronta;
        interno.retrato.nova_versao = Some("0.3.0".to_string());

        let falha = interno.trocar_canal(Canal::Piloto, |_| Err(std::io::Error::other("cheio")));
        assert!(falha.is_err());
        assert_eq!(interno.retrato.canal, Canal::Estavel);
        assert_eq!(interno.retrato.fase, Fase::Pronta);
        assert_eq!(interno.retrato.nova_versao.as_deref(), Some("0.3.0"));

        assert!(
            interno
                .trocar_canal(Canal::Piloto, |_| Ok(()))
                .is_ok_and(|t| t)
        );
        assert_eq!(interno.retrato.canal, Canal::Piloto);
        assert!(interno.retrato.nova_versao.is_none());
    }

    #[test]
    fn aviso_de_nao_concluida_resiste_a_verificacao_ate_ser_dispensado() {
        let mut interno = Interno {
            nao_concluida: true,
            ..Interno::default()
        };
        interno.falhar_verificacao(Canal::Piloto, CodigoErro::VerificacaoFalhou);
        assert_eq!(
            interno.retrato.fase,
            Fase::Ociosa,
            "canal errado é descartado"
        );

        interno.falhar_verificacao(Canal::Estavel, CodigoErro::VerificacaoFalhou);
        assert_eq!(interno.retrato.fase, Fase::Erro);
        interno.adiar();
        assert_eq!(interno.retrato.fase, Fase::Ociosa);
        assert!(interno.publicar().erro.is_none());

        interno.nao_concluida = true;
        let json = serde_json::to_value(interno.publicar()).expect("retrato deve serializar");
        assert_eq!(json["erro"]["codigo"], "ATUALIZACAO_NAO_CONCLUIDA");
        assert_eq!(json["fase"], "ociosa");
        assert_eq!(json["canal"], "estavel");
        assert_eq!(json["instalarAoSair"], false);
        assert!(json.get("novaVersao").is_none());
    }
}
