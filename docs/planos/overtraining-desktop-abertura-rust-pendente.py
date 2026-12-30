# PENDENTE (30/12): nunca compilado. Aplicar sobre 0b3ac2648 com `python <este arquivo>`, rodar cargo fmt/test/clippy e apagar este arquivo.
"""Liga a capa nativa, a principal carregando em paralelo e o portão de decisão (só depois de o binário de referência estar pronto)."""
RAIZ = "C:/Users/gusta/Documents/consultoria-app-desktop-ajustes/desktop/src-tauri/src/"


def ler(nome):
    s = open(RAIZ + nome, "rb").read().decode("utf-8")
    return s.replace("\r\n", "\n"), "\r\n" in s


def gravar(nome, s, crlf):
    open(RAIZ + nome, "wb").write((s.replace("\n", "\r\n") if crlf else s).encode("utf-8"))


def editar(nome, trocas):
    s, crlf = ler(nome)
    for antigo, novo in trocas:
        assert s.count(antigo) == 1, (nome, antigo, s.count(antigo))
        s = s.replace(antigo, novo)
    gravar(nome, s, crlf)


editar("lib.rs", [
    ("pub mod banco;\n", "pub mod banco;\npub mod capa;\n"),
    ("use crate::inicio::{inicio_abrir_agora, inicio_principal_pronta};",
     "use crate::inicio::{inicio_abrir_agora, inicio_primeiro_desenho, inicio_principal_pronta};"),
    ("""        .setup(|app| {
            let identificador""", """        .setup(|app| {
            // Antes de tudo (preferências, cofre, bandeja e WebView2): a marca já na tela. Depois da instância única,
            // que é um plugin e já encerrou a segunda abertura.
            let capa = capa::mostrar();
            let identificador"""),
    ("            inicio::iniciar(app.handle());\n", "            inicio::iniciar(app.handle(), capa);\n"),
    ("            inicio_abrir_agora,\n", "            inicio_abrir_agora,\n            inicio_primeiro_desenho,\n"),
])

inicio, crlf = ler("inicio.rs")
testes = inicio[inicio.index("#[cfg(test)]") :]
novo = '''//! Janela de início: aparece primeiro, com a marca, enquanto a versão nova é procurada e a principal carrega encoberta. Até a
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
                    "Não foi possível abrir o Overtraining. Abra de novo ou reinicie o computador.\\n\\nDetalhe: {erro}"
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
    });
}

/// A janelinha e a capa só saem com a principal desenhada na tela.
async fn revelar_principal(app: &AppHandle) {
    let encoberta = app
        .state::<EstadoInicio>()
        .encoberta
        .load(Ordering::SeqCst);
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

'''
gravar("inicio.rs", novo + testes, crlf)

editar("atualizacao.rs", [
    ("""    /// A primeira busca deste início terminou.
    procurou: bool,
""", """    /// A primeira busca deste início terminou.
    procurou: bool,
    /// A principal já carregou e está esperando: busca que não voltou segue por trás.
    principal_carregada: bool,
"""),
    ("_ if self.procurou || esgotou => PassoDoInicio::Abrir,",
     "_ if self.procurou || self.principal_carregada || esgotou => PassoDoInicio::Abrir,"),
    ("""/// "Abrir agora". Com a instalação em curso já não vale.""", """/// A principal pediu conta ou dado: carregou.
pub(crate) fn principal_carregada(app: &AppHandle) {
    let ja = app
        .state::<EstadoAtualizacao>()
        .travar()
        .principal_carregada;
    if !ja {
        mudar(app, |i| i.principal_carregada = true);
    }
}

/// "Abrir agora". Com a instalação em curso já não vale."""),
    ("""/// Janelas que precisam responder. A da verificação humana e a de início não têm edição e nunca responderiam.
fn janelas_abertas(app: &AppHandle) -> Vec<(String, String)> {
    app.webview_windows()""", """/// Janelas que precisam responder. A da verificação humana e a de início não têm edição e nunca responderiam; a principal
/// também não, antes da decisão do início: ainda está carregando, sem conta aberta.
fn janelas_abertas(app: &AppHandle) -> Vec<(String, String)> {
    let decidido = crate::inicio::decidido(app);
    app.webview_windows()"""),
    ("label != LABEL_JANELA_INICIO && !label.starts_with(PREFIXO_LABEL_VERIFICACAO)",
     """label != LABEL_JANELA_INICIO
                && (decidido || label != LABEL_JANELA_PRINCIPAL)
                && !label.starts_with(PREFIXO_LABEL_VERIFICACAO)"""),
    ("/// Quanto a janela de início espera pela busca; o download, uma vez começado, só a pessoa interrompe (\"Abrir agora\").",
     """/// O máximo que a janela de início espera pela busca (a principal carregada encerra a espera antes); o download, uma vez
/// começado, só a pessoa interrompe ("Abrir agora")."""),
    ("""    #[test]
    fn instalacao_que_falhou_nao_se_repete_sozinha() {""", """    #[test]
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
    fn instalacao_que_falhou_nao_se_repete_sozinha() {"""),
])

editar("sessao.rs", [
    ("""    entrada: EntradaRequisicaoApi,
) -> Result<RespostaApiDesktop, ErroDesktop> {
    let (resposta, evento) = estado.executar_requisicao(entrada).await?;""", """    entrada: EntradaRequisicaoApi,
) -> Result<RespostaApiDesktop, ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    let (resposta, evento) = estado.executar_requisicao(entrada).await?;"""),
    ("""    usuario_esperado: Option<String>,
) -> Result<RespostaRenovacaoDesktop, ErroDesktop> {
    let (resposta, evento) = estado""", """    usuario_esperado: Option<String>,
) -> Result<RespostaRenovacaoDesktop, ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    let (resposta, evento) = estado"""),
])

editar("banco.rs", [
    ("""#[tauri::command]
pub fn banco_apagar_conta(""", """#[tauri::command]
pub async fn banco_apagar_conta("""),
    ("""    usuario_id: String,
) -> Result<(), ErroDesktop> {
    if let Some(estado_sessao) = app.try_state::<EstadoSessao>() {""", """    usuario_id: String,
) -> Result<(), ErroDesktop> {
    crate::inicio::aguardar_decisao(&app).await;
    if let Some(estado_sessao) = app.try_state::<EstadoSessao>() {"""),
    ("""    computador_compartilhado: bool,
) -> Result<InfoBancoAberto, ErroDesktop> {
    let _ = ambiente;""", """    computador_compartilhado: bool,
) -> Result<InfoBancoAberto, ErroDesktop> {
    if !crate::inicio::decidido(&app) {
        return Err(ErroDesktop::NaoAutorizado(
            "O aplicativo ainda está abrindo.".to_string(),
        ));
    }
    let _ = ambiente;"""),
])
print("ok")
