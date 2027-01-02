//! Painel flutuante: uma janela pequena, sem moldura e por cima dos outros programas, com o dia, as tarefas e o foco. Ela não
//! fala com a API nem abre banco: a janela principal busca e publica o resumo aqui, e o que se faz no painel volta a ela como
//! pedido. Em disco só as preferências da janela (`painel.json`); o resumo fica na memória.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tokio::sync::oneshot;

use crate::banco::{EstadoBanco, hash_opaco_conta, validar_conta_com_sessao};
use crate::config::ConfigDesktop;
use crate::erro::ErroDesktop;
use crate::janelas::{
    GeometriaJanela, LABEL_JANELA_PRINCIPAL, ajustar_geometria_com_minimos,
    coletar_monitores_ativos,
};
use crate::sessao::EstadoSessao;
use crate::sistema::{EstadoSistema, focar_janela_principal};

pub const LABEL_PAINEL: &str = "painel";
/// Para o painel e a principal: preferências e resumo.
const EVENTO_PAINEL: &str = "overtraining:painel";
/// Só para a principal: o que a pessoa fez no painel.
const EVENTO_PEDIDO: &str = "overtraining:painel-pedido";
/// Só para a principal: abrir uma tela.
const EVENTO_ABRIR: &str = "overtraining:painel-abrir";

/// Os únicos comandos do aplicativo que a janela do painel chama. A capability (`capabilities/painel.json`) só cobre os do
/// Tauri e dos plugins: os do aplicativo valem para toda janela local se não forem barrados aqui (`lib.rs`).
const COMANDOS_DO_PAINEL: [&str; 9] = [
    "painel_ler",
    "painel_ajustar",
    "painel_fechar",
    "painel_pedir",
    "painel_abrir_principal",
    "relogio_agir",
    "janela_iniciar_arraste",
    "musica_ler",
    "musica_agir",
];

pub fn comando_permitido(label: &str, comando: &str) -> bool {
    label != LABEL_PAINEL || COMANDOS_DO_PAINEL.contains(&comando)
}

/// Tamanhos em pixels lógicos.
const PAINEL: (f64, f64) = (360.0, 540.0);
const PAINEL_MINIMO: (f64, f64) = (320.0, 400.0);
const BARRA: (f64, f64) = (340.0, 60.0);
/// Largura fixa com a música ligada: a barra não muda de tamanho a cada programa que abre ou fecha.
const BARRA_COM_MUSICA: (f64, f64) = (600.0, 60.0);
/// Em pixels físicos, só para a conta dos monitores não esticar a barra.
const MINIMO_NO_MONITOR: (u32, u32) = (120, 40);
const RESUMO_MAXIMO_BYTES: usize = 64 * 1024;
const TITULO_MAXIMO: usize = 200;
const PRAZO_DO_PEDIDO: Duration = Duration::from_secs(20);
const ESPERA_PARA_GRAVAR: Duration = Duration::from_millis(500);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Preferencias {
    /// Aberto na última vez: volta ao abrir o programa. Desligado por padrão.
    pub aberto: bool,
    /// Barra fina no lugar do painel.
    pub barra: bool,
    /// Sempre por cima dos outros programas.
    pub fixado: bool,
    /// Nomes e títulos escondidos, no painel e nas notificações.
    pub oculto: bool,
    /// O que está tocando no computador, no rodapé do painel e na barra (só no Windows).
    pub musica: bool,
    /// Posição (das duas formas) e tamanho (só do painel), em pixels físicos.
    pub geometria: Option<GeometriaJanela>,
}

impl Default for Preferencias {
    fn default() -> Self {
        Self {
            aberto: false,
            barra: false,
            fixado: true,
            oculto: false,
            musica: true,
            geometria: None,
        }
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

/// O que o painel pede à janela principal. Lista fechada: o que não está aqui não passa.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "tipo",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Pedido {
    CriarTarefa { pedido_id: String, titulo: String },
    ConcluirTarefa { id: String },
    ReabrirTarefa { id: String },
}

impl Pedido {
    fn validar(&self) -> Result<(), ErroDesktop> {
        let id_valido = |id: &str| {
            !id.is_empty()
                && id.len() <= 64
                && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
        };
        let valido = match self {
            Self::CriarTarefa { pedido_id, titulo } => {
                let letras = titulo.trim().chars().count();
                id_valido(pedido_id) && letras > 0 && letras <= TITULO_MAXIMO
            }
            Self::ConcluirTarefa { id } | Self::ReabrirTarefa { id } => id_valido(id),
        };
        valido
            .then_some(())
            .ok_or_else(|| ErroDesktop::ConfiguracaoInvalida("Pedido inválido.".to_string()))
    }
}

/// Telas que o painel sabe abrir na principal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Destino {
    Inicio,
    Agenda,
    Atualizacoes,
    Mensagens,
    Interessados,
    Tarefas,
    Foco,
}

#[derive(Serialize, Clone)]
struct PedidoEmitido {
    id: u64,
    pedido: Pedido,
}

struct Publicado {
    /// Hash opaco da conta: o resumo só vale enquanto o banco dela está aberto.
    conta: String,
    resumo: Value,
}

type Resposta = Result<(), String>;

pub struct EstadoPainel {
    arquivo: PathBuf,
    preferencias: Mutex<Preferencias>,
    publicado: Mutex<Option<Publicado>>,
    pedidos: Mutex<HashMap<u64, oneshot::Sender<Resposta>>>,
    proximo_pedido: AtomicU64,
    gravacoes: AtomicU64,
}

fn travar<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl EstadoPainel {
    fn carregar(arquivo: PathBuf) -> Self {
        Self {
            preferencias: Mutex::new(ler_preferencias(&arquivo)),
            arquivo,
            publicado: Mutex::new(None),
            pedidos: Mutex::new(HashMap::new()),
            proximo_pedido: AtomicU64::new(1),
            gravacoes: AtomicU64::new(0),
        }
    }

    pub fn preferencias(&self) -> Preferencias {
        *travar(&self.preferencias)
    }

    /// Muda e grava. Sem disco vale até fechar o programa.
    fn mudar(&self, mudanca: impl FnOnce(&mut Preferencias)) -> Preferencias {
        let mut guarda = travar(&self.preferencias);
        mudanca(&mut guarda);
        let _ = gravar_preferencias(&self.arquivo, &guarda);
        *guarda
    }

    fn publicar(&self, conta: String, resumo: Value) -> Result<(), ErroDesktop> {
        if serde_json::to_vec(&resumo).map_or(true, |bytes| bytes.len() > RESUMO_MAXIMO_BYTES) {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "O resumo do painel passou do tamanho permitido.".to_string(),
            ));
        }
        *travar(&self.publicado) = Some(Publicado { conta, resumo });
        Ok(())
    }

    /// Nada quando a sessão acabou: o banco da conta fechou ou é de outra.
    fn resumo(&self, principal: &EstadoBanco) -> Option<Value> {
        travar(&self.publicado)
            .as_ref()
            .filter(|p| principal.conta_aberta(&p.conta))
            .map(|p| p.resumo.clone())
    }

    fn esquecer(&self) {
        *travar(&self.publicado) = None;
        // Quem esperava resposta recebe a falha na hora.
        travar(&self.pedidos).clear();
    }

    fn abrir_pedido(&self) -> (u64, oneshot::Receiver<Resposta>) {
        let (envio, resposta) = oneshot::channel();
        let id = self.proximo_pedido.fetch_add(1, Ordering::Relaxed);
        travar(&self.pedidos).insert(id, envio);
        (id, resposta)
    }

    fn responder(&self, id: u64, resposta: Resposta) {
        if let Some(envio) = travar(&self.pedidos).remove(&id) {
            let _ = envio.send(resposta);
        }
    }
}

/// Chamado no `setup`, antes do relógio e das notificações.
pub fn iniciar(app: &AppHandle) {
    let pasta = app.path().app_local_data_dir().unwrap_or_default();
    app.manage(EstadoPainel::carregar(pasta.join("painel.json")));
}

/// O olho: vale para as notificações que o Rust monta.
pub(crate) fn nomes_escondidos(app: &AppHandle) -> bool {
    app.try_state::<EstadoPainel>()
        .is_some_and(|estado| estado.preferencias().oculto)
}

/// A música só é lida com a preferência ligada e a sessão em pé.
pub(crate) fn quer_musica(app: &AppHandle) -> bool {
    let estado = app.state::<EstadoPainel>();
    estado.preferencias().musica && estado.resumo(&app.state::<EstadoBanco>()).is_some()
}

#[derive(Serialize, Clone)]
struct Retrato {
    preferencias: Preferencias,
    resumo: Option<Value>,
}

fn retrato(app: &AppHandle) -> Retrato {
    let estado = app.state::<EstadoPainel>();
    Retrato {
        preferencias: estado.preferencias(),
        resumo: estado.resumo(&app.state::<EstadoBanco>()),
    }
}

fn avisar(app: &AppHandle) {
    let retrato = retrato(app);
    for label in [LABEL_PAINEL, LABEL_JANELA_PRINCIPAL] {
        let _ = app.emit_to(label, EVENTO_PAINEL, &retrato);
    }
}

/// Fim ou troca de sessão: o painel fica só com "Entre no Overtraining".
pub(crate) fn limpar(app: &AppHandle) {
    if let Some(estado) = app.try_state::<EstadoPainel>() {
        estado.esquecer();
        avisar(app);
    }
}

fn aplicar_forma(janela: &WebviewWindow, preferencias: Preferencias) {
    if preferencias.barra {
        let _ = janela.set_resizable(false);
        let _ = janela.set_min_size(None::<LogicalSize<f64>>);
        let (largura, altura) = if cfg!(windows) && preferencias.musica {
            BARRA_COM_MUSICA
        } else {
            BARRA
        };
        let _ = janela.set_size(LogicalSize::new(largura, altura));
    } else {
        let _ = janela.set_resizable(true);
        let _ = janela.set_min_size(Some(LogicalSize::new(PAINEL_MINIMO.0, PAINEL_MINIMO.1)));
        match preferencias.geometria {
            Some(g) => {
                let _ = janela.set_size(PhysicalSize::new(g.largura, g.altura));
            }
            None => {
                let _ = janela.set_size(LogicalSize::new(PAINEL.0, PAINEL.1));
            }
        }
    }
    // Monitor que sumiu (ou o painel que cresceu a partir da barra na beirada): volta para uma tela visível.
    if let (Ok(posicao), Ok(tamanho)) = (janela.outer_position(), janela.outer_size()) {
        let guardada = preferencias
            .geometria
            .map_or((posicao.x, posicao.y), |g| (g.x, g.y));
        let ajustada = ajustar_geometria_com_minimos(
            GeometriaJanela {
                x: guardada.0,
                y: guardada.1,
                largura: tamanho.width,
                altura: tamanho.height,
            },
            &coletar_monitores_ativos(janela.app_handle()),
            MINIMO_NO_MONITOR,
        );
        let _ = janela.set_position(PhysicalPosition::new(ajustada.x, ajustada.y));
    }
}

/// Posição das duas formas; tamanho só o do painel. Minimizada, o Windows manda -32000 e zero.
fn nova_geometria(
    anterior: Option<GeometriaJanela>,
    barra: bool,
    atual: GeometriaJanela,
) -> Option<GeometriaJanela> {
    if atual.x <= -30_000 || atual.largura == 0 || atual.altura == 0 {
        return anterior;
    }
    match (barra, anterior) {
        (false, _) => Some(atual),
        (true, Some(g)) => Some(GeometriaJanela {
            x: atual.x,
            y: atual.y,
            ..g
        }),
        (true, None) => None,
    }
}

fn anotar_geometria(janela: &WebviewWindow) {
    let app = janela.app_handle().clone();
    let (Ok(posicao), Ok(tamanho)) = (janela.outer_position(), janela.inner_size()) else {
        return;
    };
    let estado = app.state::<EstadoPainel>();
    {
        let mut preferencias = travar(&estado.preferencias);
        preferencias.geometria = nova_geometria(
            preferencias.geometria,
            preferencias.barra,
            GeometriaJanela {
                x: posicao.x,
                y: posicao.y,
                largura: tamanho.width,
                altura: tamanho.height,
            },
        );
    }
    // Arrastar manda dezenas de eventos: grava quando parar.
    let vez = estado.gravacoes.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(ESPERA_PARA_GRAVAR).await;
        let estado = app.state::<EstadoPainel>();
        if estado.gravacoes.load(Ordering::SeqCst) == vez {
            estado.mudar(|_| {});
        }
    });
}

/// Abre sem tirar o foco de onde a pessoa está. Só de tarefa assíncrona: criar janela dentro de comando síncrono ou de
/// evento trava no Windows.
async fn abrir(app: &AppHandle) -> Result<(), ErroDesktop> {
    let estado = app.state::<EstadoPainel>();
    if let Some(janela) = app.get_webview_window(LABEL_PAINEL) {
        let _ = janela.unminimize();
        let _ = janela.show();
        return Ok(());
    }
    let preferencias = estado.mudar(|p| p.aberto = true);
    let janela = WebviewWindowBuilder::new(app, LABEL_PAINEL, WebviewUrl::App("index.html".into()))
        .title("Overtraining — Painel")
        .inner_size(PAINEL.0, PAINEL.1)
        .decorations(false)
        .skip_taskbar(true)
        .always_on_top(preferencias.fixado)
        .focused(false)
        .maximizable(false)
        .minimizable(false)
        .background_color(tauri::window::Color(10, 10, 10, 255))
        .initialization_script("window.__semAbertura = true;")
        .build()
        .map_err(|_| ErroDesktop::Interno("Não foi possível abrir o painel.".to_string()))?;
    aplicar_forma(&janela, preferencias);

    let observada = janela.clone();
    janela.on_window_event(move |evento| match evento {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => anotar_geometria(&observada),
        // A pessoa fechou (Alt+F4). Encerrar o programa não passa por aqui e o painel volta na próxima abertura.
        WindowEvent::CloseRequested { .. } => {
            let app = observada.app_handle();
            let encerrando = app
                .try_state::<EstadoSistema>()
                .is_some_and(|s| !s.em_execucao());
            if !encerrando {
                app.state::<EstadoPainel>().mudar(|p| p.aberto = false);
                avisar(app);
            }
        }
        _ => {}
    });
    avisar(app);
    Ok(())
}

pub(crate) fn abrir_depois(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = abrir(&app).await;
    });
}

/// Ao abrir o programa, se estava aberto da última vez.
pub(crate) fn restaurar(app: &AppHandle) {
    if app
        .try_state::<EstadoPainel>()
        .is_some_and(|e| e.preferencias().aberto)
    {
        abrir_depois(app);
    }
}

/// A principal foi destruída: sem ela o painel não tem quem busque. Volta na próxima abertura.
pub(crate) fn destruir(app: &AppHandle) {
    if let Some(janela) = app.get_webview_window(LABEL_PAINEL) {
        let _ = janela.destroy();
    }
}

pub(crate) fn so_da(janela: &WebviewWindow, label: &str) -> Result<(), ErroDesktop> {
    (janela.label() == label).then_some(()).ok_or_else(|| {
        ErroDesktop::NaoAutorizado("Comando não permitido para esta janela.".to_string())
    })
}

// ---- Comandos Tauri ----

#[tauri::command]
pub async fn painel_abrir(app: AppHandle, janela: WebviewWindow) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_JANELA_PRINCIPAL)?;
    abrir(&app).await
}

#[tauri::command]
pub fn painel_fechar(app: AppHandle, janela: WebviewWindow) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_PAINEL)?;
    app.state::<EstadoPainel>().mudar(|p| p.aberto = false);
    destruir(&app);
    avisar(&app);
    Ok(())
}

#[derive(Serialize)]
pub struct Leitura {
    preferencias: Preferencias,
    resumo: Option<Value>,
    relogio: Option<Value>,
}

#[tauri::command]
pub fn painel_ler(app: AppHandle, janela: WebviewWindow) -> Result<Leitura, ErroDesktop> {
    if janela.label() != LABEL_JANELA_PRINCIPAL {
        so_da(&janela, LABEL_PAINEL)?;
    }
    let Retrato {
        preferencias,
        resumo,
    } = retrato(&app);
    let relogio = (janela.label() == LABEL_PAINEL)
        .then(|| crate::relogio::visao_atual(&app))
        .flatten();
    Ok(Leitura {
        preferencias,
        resumo,
        relogio,
    })
}

#[tauri::command]
pub fn painel_ajustar(
    app: AppHandle,
    janela: WebviewWindow,
    barra: Option<bool>,
    fixado: Option<bool>,
    oculto: Option<bool>,
    musica: Option<bool>,
) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_PAINEL)?;
    let mudou_forma = barra.is_some_and(|b| b != app.state::<EstadoPainel>().preferencias().barra);
    let preferencias = app.state::<EstadoPainel>().mudar(|p| {
        p.barra = barra.unwrap_or(p.barra);
        p.fixado = fixado.unwrap_or(p.fixado);
        p.oculto = oculto.unwrap_or(p.oculto);
        p.musica = musica.unwrap_or(p.musica);
    });
    if mudou_forma {
        aplicar_forma(&janela, preferencias);
    }
    if fixado.is_some() {
        let _ = janela.set_always_on_top(preferencias.fixado);
    }
    avisar(&app);
    Ok(())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn painel_publicar(
    app: AppHandle,
    janela: WebviewWindow,
    sessao: State<'_, EstadoSessao>,
    banco: State<'_, EstadoBanco>,
    config: State<'_, ConfigDesktop>,
    consultoria_id: String,
    usuario_id: String,
    resumo: Value,
) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_JANELA_PRINCIPAL)?;
    validar_conta_com_sessao(&sessao.resumo_estado()?, &consultoria_id, &usuario_id)?;
    let conta = hash_opaco_conta(config.ambiente, &consultoria_id, &usuario_id)?;
    // Resumo que chega depois do "Sair" não volta ao painel.
    if !banco.conta_aberta(&conta) {
        return Err(ErroDesktop::NaoAutorizado(
            "Entre na conta para usar o painel.".to_string(),
        ));
    }
    app.state::<EstadoPainel>().publicar(conta, resumo)?;
    avisar(&app);
    Ok(())
}

#[tauri::command]
pub fn painel_limpar(app: AppHandle, janela: WebviewWindow) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_JANELA_PRINCIPAL)?;
    limpar(&app);
    Ok(())
}

/// Entrega o pedido à principal e espera o resultado, para o painel só limpar o campo quando deu certo.
#[tauri::command]
pub async fn painel_pedir(
    app: AppHandle,
    janela: WebviewWindow,
    pedido: Pedido,
) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_PAINEL)?;
    pedido.validar()?;
    let estado = app.state::<EstadoPainel>();
    if estado.resumo(&app.state::<EstadoBanco>()).is_none() {
        return Err(ErroDesktop::NaoAutorizado(
            "Entre no Overtraining.".to_string(),
        ));
    }
    let (id, resposta) = estado.abrir_pedido();
    let _ = app.emit_to(
        LABEL_JANELA_PRINCIPAL,
        EVENTO_PEDIDO,
        PedidoEmitido { id, pedido },
    );
    match tokio::time::timeout(PRAZO_DO_PEDIDO, resposta).await {
        Ok(Ok(Ok(()))) => Ok(()),
        Ok(Ok(Err(mensagem))) => Err(ErroDesktop::PedidoDoPainel(mensagem)),
        _ => {
            estado.responder(id, Err(String::new()));
            Err(ErroDesktop::PedidoDoPainel(
                "Sem resposta do Overtraining. Confira na janela principal.".to_string(),
            ))
        }
    }
}

#[tauri::command]
pub fn painel_responder(
    app: AppHandle,
    janela: WebviewWindow,
    id: u64,
    erro: Option<String>,
) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_JANELA_PRINCIPAL)?;
    app.state::<EstadoPainel>()
        .responder(id, erro.map_or(Ok(()), Err));
    Ok(())
}

#[tauri::command]
pub fn painel_abrir_principal(
    app: AppHandle,
    janela: WebviewWindow,
    destino: Destino,
) -> Result<(), ErroDesktop> {
    so_da(&janela, LABEL_PAINEL)?;
    focar_janela_principal(&app);
    let _ = app.emit_to(LABEL_JANELA_PRINCIPAL, EVENTO_ABRIR, destino);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::banco::tests::{ProvedorChaveMemoria, diretorio_temporario_teste};
    use crate::config::AmbienteDesktop;
    use crate::janelas::AreaMonitor;
    use serde_json::json;
    use std::sync::Arc;

    fn estado(pasta: &Path) -> EstadoPainel {
        EstadoPainel::carregar(pasta.join("painel.json"))
    }

    #[test]
    fn o_painel_so_chama_a_sua_lista_de_comandos() {
        for proibido in [
            "sessao_requisicao_api",
            "sessao_definir_tokens",
            "sessao_encerrar",
            "banco_kv_ler",
            "banco_abrir_conta",
            "arquivos_ler_bloco",
            "relogio_abrir",
            "painel_publicar",
            "painel_responder",
            "sistema_notificar",
            "abrir_janela_auxiliar",
        ] {
            assert!(!comando_permitido(LABEL_PAINEL, proibido), "{proibido}");
            assert!(comando_permitido(LABEL_JANELA_PRINCIPAL, proibido));
        }
        assert!(comando_permitido(LABEL_PAINEL, "painel_ler"));
        assert!(comando_permitido(LABEL_PAINEL, "relogio_agir"));
        assert!(comando_permitido(LABEL_PAINEL, "musica_ler"));
        assert!(comando_permitido(LABEL_PAINEL, "musica_agir"));
    }

    #[test]
    fn a_capability_do_painel_so_escuta_eventos() {
        let capability: Value =
            serde_json::from_str(include_str!("../capabilities/painel.json")).unwrap();
        assert_eq!(capability["windows"], json!([LABEL_PAINEL]));
        assert_eq!(
            capability["permissions"],
            json!(["core:event:allow-listen", "core:event:allow-unlisten"])
        );
        assert!(capability.get("remote").is_none());
    }

    #[test]
    fn preferencias_voltam_ao_reabrir_e_o_painel_nasce_desligado() {
        let pasta = diretorio_temporario_teste("painel_preferencias");
        let novo = estado(&pasta).preferencias();
        assert!(!novo.aberto && !novo.oculto && !novo.barra);
        assert!(novo.fixado && novo.musica);
        estado(&pasta).mudar(|p| {
            p.aberto = true;
            p.oculto = true;
            p.geometria = Some(GeometriaJanela {
                x: 1900,
                y: 40,
                largura: 360,
                altura: 540,
            });
        });
        let relido = estado(&pasta).preferencias();
        assert!(relido.aberto && relido.oculto);
        assert_eq!(relido.geometria.map(|g| g.x), Some(1900));
        estado(&pasta).mudar(|p| p.musica = false);
        assert!(!estado(&pasta).preferencias().musica);
        // Gravado por uma versão sem a música: o resto fica e ela nasce ligada.
        fs::write(pasta.join("painel.json"), br#"{"oculto":true}"#).unwrap();
        let antigo = estado(&pasta).preferencias();
        assert!(antigo.oculto && antigo.musica);
        let _ = fs::remove_dir_all(&pasta);
    }

    #[test]
    fn barra_com_monitor_ausente_volta_para_a_tela_sem_crescer() {
        let monitor = AreaMonitor {
            x: 0,
            y: 0,
            largura: 1920,
            altura: 1080,
        };
        let barra = GeometriaJanela {
            x: 2500,
            y: 30,
            largura: 340,
            altura: 56,
        };
        let ajustada = ajustar_geometria_com_minimos(barra, &[monitor], MINIMO_NO_MONITOR);
        assert_eq!((ajustada.largura, ajustada.altura), (340, 56));
        assert!(ajustada.x >= 0 && ajustada.x + 340 <= 1920);
        // Num monitor que existe, a barra fica onde estava.
        let no_lugar = GeometriaJanela { x: 100, ..barra };
        assert_eq!(
            ajustar_geometria_com_minimos(no_lugar, &[monitor], MINIMO_NO_MONITOR),
            no_lugar
        );
    }

    #[test]
    fn a_barra_guarda_a_posicao_sem_perder_o_tamanho_do_painel() {
        let painel = GeometriaJanela {
            x: 10,
            y: 10,
            largura: 360,
            altura: 540,
        };
        let barra = GeometriaJanela {
            x: 500,
            y: 600,
            largura: 340,
            altura: 60,
        };
        assert_eq!(
            nova_geometria(Some(painel), true, barra),
            Some(GeometriaJanela {
                x: 500,
                y: 600,
                ..painel
            })
        );
        let minimizada = GeometriaJanela {
            x: -32_000,
            y: -32_000,
            largura: 0,
            altura: 0,
        };
        assert_eq!(
            nova_geometria(Some(painel), false, minimizada),
            Some(painel)
        );
    }

    #[test]
    fn resumo_some_quando_a_sessao_fecha_ou_troca_de_conta() {
        let pasta = diretorio_temporario_teste("painel_sessao");
        let banco = EstadoBanco::com_provedor(Arc::new(ProvedorChaveMemoria::default()));
        let painel = estado(&pasta);
        let conta = hash_opaco_conta(AmbienteDesktop::Dev, "c1", "u1").unwrap();
        let entrar = |usuario: &str| {
            banco
                .abrir_conta(&pasta, AmbienteDesktop::Dev, "c1", usuario, false)
                .unwrap();
        };
        entrar("u1");
        painel.publicar(conta, json!({ "a": 1 })).unwrap();
        assert!(painel.resumo(&banco).is_some());
        entrar("u2");
        assert!(painel.resumo(&banco).is_none(), "outra conta não vê");
        entrar("u1");
        let (_, mut resposta) = painel.abrir_pedido();
        painel.esquecer();
        assert!(painel.resumo(&banco).is_none());
        assert!(resposta.try_recv().is_err(), "o pedido pendente falha");
        let grande = json!("x".repeat(RESUMO_MAXIMO_BYTES));
        assert!(painel.publicar("c".into(), grande).is_err());
        let _ = fs::remove_dir_all(&pasta);
    }

    #[test]
    fn pedido_fora_da_lista_ou_invalido_nao_passa() {
        let ler = |valor: Value| serde_json::from_value::<Pedido>(valor);
        assert!(ler(json!({ "tipo": "EXCLUIR_TAREFA", "id": "1" })).is_err());
        assert!(serde_json::from_value::<Destino>(json!("https://exemplo.com")).is_err());
        let criar = |titulo: &str| {
            ler(json!({ "tipo": "CRIAR_TAREFA", "pedidoId": "p-1", "titulo": titulo }))
                .unwrap()
                .validar()
        };
        assert!(criar("Ligar amanhã").is_ok());
        assert!(criar("   ").is_err());
        assert!(criar(&"a".repeat(TITULO_MAXIMO + 1)).is_err());
        assert!(
            ler(json!({ "tipo": "CONCLUIR_TAREFA", "id": "../x" }))
                .unwrap()
                .validar()
                .is_err()
        );
    }
}
