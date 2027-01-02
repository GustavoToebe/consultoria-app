use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use chrono::Utc;
use serde::Serialize;
#[cfg(target_os = "macos")]
use tauri::menu::SubmenuBuilder;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;

use crate::atualizacao;
use crate::config::{AmbienteDesktop, ConfigDesktop};
use crate::erro::{ErroDesktop, sanitizar_mensagem};
use crate::inicio::LABEL_JANELA_INICIO;
use crate::painel;

/// Evento emitido quando o usuário aciona "Verificar atualizações" pela bandeja ou menu nativo.
pub const EVENTO_VERIFICAR_ATUALIZACOES: &str = "overtraining:verificar-atualizacoes";

/// Evento emitido quando o usuário aciona "Gerar diagnóstico" pelo menu nativo.
pub const EVENTO_ABRIR_DIAGNOSTICO: &str = "overtraining:abrir-diagnostico";

/// Evento emitido quando a janela principal é ocultada para a bandeja ou restaurada.
pub const EVENTO_JANELA_VISIBILIDADE: &str = "overtraining:janela-visibilidade";

/// "Sair" da bandeja com alteração não salva: a janela principal pergunta ou diz qual janela segurou.
const EVENTO_SAIDA_IMPEDIDA: &str = "overtraining:saida-impedida";

/// Janela padrão de deduplicação de notificações do sistema (60 segundos).
pub const JANELA_DEDUPLICACAO_NOTIFICACAO: Duration = Duration::from_secs(60);

const ID_BANDEJA: &str = "overtraining-bandeja";
const ID_MENU_ABRIR: &str = "sistema_abrir";
const ID_MENU_VERIFICAR_ATUALIZACOES: &str = "sistema_verificar_atualizacoes";
#[cfg(target_os = "macos")]
const ID_MENU_DIAGNOSTICO: &str = "sistema_diagnostico";
const ID_MENU_ENCERRAR: &str = "sistema_encerrar";
const ID_MENU_PAINEL: &str = "sistema_painel";
#[cfg(target_os = "macos")]
const ID_MENU_FECHAR_JANELA: &str = "sistema_fechar_janela";
#[cfg(target_os = "macos")]
const ID_MENU_MINIMIZAR: &str = "sistema_minimizar";

/// Payload emitido ao alterar a visibilidade da janela principal (bandeja / restauração).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PayloadJanelaVisibilidade {
    pub visivel: bool,
}

/// Resumo técnico sanitizado para suporte, livre de tokens, e-mails ou caminhos pessoais.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticoDesktop {
    pub versao_app: String,
    pub sistema_operacional: String,
    pub arquitetura: String,
    pub ambiente: AmbienteDesktop,
    pub gerado_em_utc: String,
    pub resumo_texto: String,
}

/// Resultado do envio de notificação nativa com deduplicação.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoNotificacao {
    pub enviada: bool,
    pub deduplicada: bool,
    /// Há foco rodando: aparece junto dos outros quando ele terminar.
    pub guardada: bool,
}

/// Estado do módulo de sistema (deduplicação de notificações e segundo plano na bandeja).
pub struct EstadoSistema {
    notificacoes_recentes: Mutex<HashMap<String, Instant>>,
    manter_em_segundo_plano: AtomicBool,
    encerrando_app: AtomicBool,
}

impl Default for EstadoSistema {
    fn default() -> Self {
        Self {
            notificacoes_recentes: Mutex::new(HashMap::new()),
            manter_em_segundo_plano: AtomicBool::new(true),
            encerrando_app: AtomicBool::new(false),
        }
    }
}

impl EstadoSistema {
    pub fn novo() -> Self {
        Self::default()
    }

    pub fn deve_ocultar_ao_fechar(&self) -> bool {
        !self.encerrando_app.load(Ordering::SeqCst)
            && self.manter_em_segundo_plano.load(Ordering::SeqCst)
    }

    /// Falso depois que o encerramento começou.
    pub fn em_execucao(&self) -> bool {
        !self.encerrando_app.load(Ordering::SeqCst)
    }

    pub fn definir_segundo_plano(&self, ativo: bool) {
        self.manter_em_segundo_plano.store(ativo, Ordering::SeqCst);
    }

    pub fn marcar_encerramento(&self) {
        self.encerrando_app.store(true, Ordering::SeqCst);
    }

    /// Registra a chave de notificação se estiver fora da janela de deduplicação.
    /// Retorna `true` quando a notificação deve ser enviada e `false` quando deve ser suprimida.
    pub fn registrar_notificacao_se_permitida(
        &self,
        chave: &str,
        agora: Instant,
        janela: Duration,
    ) -> bool {
        let Ok(mut guarda) = self.notificacoes_recentes.lock() else {
            return false;
        };

        guarda.retain(|_, instante| agora.saturating_duration_since(*instante) < janela);

        if let Some(ultimo) = guarda.get(chave)
            && agora.saturating_duration_since(*ultimo) < janela
        {
            return false;
        }

        guarda.insert(chave.to_string(), agora);
        true
    }
}

/// Valida estritamente um link externo antes de abrir no navegador padrão.
/// Aceita apenas `https://` com host válido e sem credenciais embutidas.
pub fn validar_url_externa(url_str: &str) -> Result<Url, ErroDesktop> {
    let limpa = url_str.trim();
    if limpa.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O endereço externo não pode estar vazio.".to_string(),
        ));
    }

    let url = Url::parse(limpa).map_err(|_| {
        ErroDesktop::ConfiguracaoInvalida("Endereço externo em formato inválido.".to_string())
    })?;

    if url.scheme() != "https" {
        return Err(ErroDesktop::NaoAutorizado(
            "Apenas links externos com HTTPS são permitidos.".to_string(),
        ));
    }

    if !url.username().is_empty() || url.password().is_some() {
        return Err(ErroDesktop::NaoAutorizado(
            "Links externos não podem conter credenciais embutidas.".to_string(),
        ));
    }

    if url.host_str().is_none() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O link externo precisa informar um domínio válido.".to_string(),
        ));
    }

    Ok(url)
}

/// Gera diagnóstico técnico sanitizado sem dados pessoais, caminhos de usuário ou segredos.
pub fn construir_diagnostico_sanitizado(
    versao_app: &str,
    sistema_operacional: &str,
    arquitetura: &str,
    ambiente: AmbienteDesktop,
) -> DiagnosticoDesktop {
    let gerado_em_utc = Utc::now().to_rfc3339();
    let rotulo_ambiente = match ambiente {
        AmbienteDesktop::Producao => "producao",
        AmbienteDesktop::Piloto => "piloto",
        AmbienteDesktop::Dev => "dev",
    };

    let resumo_bruto = format!(
        "Overtraining Desktop v{versao_app} | SO: {sistema_operacional} ({arquitetura}) | Ambiente: {rotulo_ambiente} | Gerado em: {gerado_em_utc}"
    );
    let resumo_texto = sanitizar_mensagem(&resumo_bruto);

    DiagnosticoDesktop {
        versao_app: versao_app.to_string(),
        sistema_operacional: sistema_operacional.to_string(),
        arquitetura: arquitetura.to_string(),
        ambiente,
        gerado_em_utc,
        resumo_texto,
    }
}

/// Emite o estado de visibilidade da janela principal para pausar ou retomar timers/animações.
pub fn emitir_visibilidade_janela_principal(app: &AppHandle, visivel: bool) {
    let _ = app.emit(
        EVENTO_JANELA_VISIBILIDADE,
        PayloadJanelaVisibilidade { visivel },
    );
}

/// Com a janela de início aberta, é ela que vem para a frente: a principal ainda não está pronta.
pub(crate) fn focar_janela_principal(app: &AppHandle) {
    match app.get_webview_window(LABEL_JANELA_INICIO) {
        Some(inicio) => {
            let _ = inicio.set_focus();
        }
        None => mostrar_janela_principal(app),
    }
}

pub(crate) fn mostrar_janela_principal(app: &AppHandle) {
    if let Some(janela) = app.get_webview_window("main") {
        let _ = janela.unminimize();
        let _ = janela.show();
        let _ = janela.set_focus();
        emitir_visibilidade_janela_principal(app, true);
    }
}

/// Configura o ícone de bandeja do sistema (todos os SOs) e o menu global nativo apenas no macOS.
pub fn configurar_bandeja_e_menu(app: &tauri::App) -> Result<(), ErroDesktop> {
    let item_abrir = MenuItemBuilder::with_id(ID_MENU_ABRIR, "Abrir Overtraining")
        .build(app)
        .map_err(|_| ErroDesktop::Interno("Falha ao criar item de menu da bandeja.".to_string()))?;
    let item_painel = MenuItemBuilder::with_id(ID_MENU_PAINEL, "Painel flutuante")
        .build(app)
        .map_err(|_| ErroDesktop::Interno("Falha ao criar item do painel.".to_string()))?;
    let item_atualizar =
        MenuItemBuilder::with_id(ID_MENU_VERIFICAR_ATUALIZACOES, "Verificar atualizações")
            .build(app)
            .map_err(|_| {
                ErroDesktop::Interno("Falha ao criar item de atualizações da bandeja.".to_string())
            })?;
    let item_encerrar = MenuItemBuilder::with_id(ID_MENU_ENCERRAR, "Sair do Overtraining")
        .build(app)
        .map_err(|_| {
            ErroDesktop::Interno("Falha ao criar item de encerramento da bandeja.".to_string())
        })?;
    let separador = PredefinedMenuItem::separator(app)
        .map_err(|_| ErroDesktop::Interno("Falha ao criar separador da bandeja.".to_string()))?;

    let menu_bandeja = MenuBuilder::new(app)
        .items(&[
            &item_abrir,
            &item_painel,
            &item_atualizar,
            &separador,
            &item_encerrar,
        ])
        .build()
        .map_err(|_| ErroDesktop::Interno("Falha ao montar menu da bandeja.".to_string()))?;

    let mut construtor_bandeja = TrayIconBuilder::with_id(ID_BANDEJA)
        .tooltip("Overtraining")
        .menu(&menu_bandeja)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|bandeja, evento| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = evento
            {
                focar_janela_principal(bandeja.app_handle());
            }
        });

    if let Some(icone) = app.default_window_icon().cloned() {
        construtor_bandeja = construtor_bandeja.icon(icone);
    }

    construtor_bandeja.build(app).map_err(|_| {
        ErroDesktop::Interno("Não foi possível inicializar o ícone da bandeja.".to_string())
    })?;

    // No Windows e Linux a janela é frameless sem barra de menu clássica.
    // Mantemos o menu nativo (Arquivo, Janela, Ajuda) apenas no macOS, onde vive na barra global.
    #[cfg(target_os = "macos")]
    {
        let arq_fechar = MenuItemBuilder::with_id(ID_MENU_FECHAR_JANELA, "Fechar janela")
            .accelerator("CmdOrCtrl+W")
            .build(app)
            .map_err(|_| ErroDesktop::Interno("Falha ao criar menu Arquivo.".to_string()))?;
        let arq_encerrar = MenuItemBuilder::with_id(ID_MENU_ENCERRAR, "Encerrar Overtraining")
            .accelerator("CmdOrCtrl+Q")
            .build(app)
            .map_err(|_| ErroDesktop::Interno("Falha ao criar menu Encerrar.".to_string()))?;
        let submenu_arquivo = SubmenuBuilder::new(app, "Arquivo")
            .items(&[&arq_fechar, &arq_encerrar])
            .build()
            .map_err(|_| ErroDesktop::Interno("Falha ao montar submenu Arquivo.".to_string()))?;

        // Sem este menu o macOS não entrega Cmd+C, Cmd+V e companhia aos campos. Fica em segundo: o primeiro submenu
        // vira o menu do aplicativo.
        let submenu_editar = SubmenuBuilder::new(app, "Editar")
            .undo_with_text("Desfazer")
            .redo_with_text("Refazer")
            .separator()
            .cut_with_text("Recortar")
            .copy_with_text("Copiar")
            .paste_with_text("Colar")
            .select_all_with_text("Selecionar tudo")
            .build()
            .map_err(|_| ErroDesktop::Interno("Falha ao montar submenu Editar.".to_string()))?;

        let jan_principal = MenuItemBuilder::with_id(ID_MENU_ABRIR, "Focar janela principal")
            .build(app)
            .map_err(|_| ErroDesktop::Interno("Falha ao criar item de Janela.".to_string()))?;
        let jan_minimizar = MenuItemBuilder::with_id(ID_MENU_MINIMIZAR, "Minimizar")
            .accelerator("CmdOrCtrl+M")
            .build(app)
            .map_err(|_| ErroDesktop::Interno("Falha ao criar item Minimizar.".to_string()))?;
        let submenu_janela = SubmenuBuilder::new(app, "Janela")
            .items(&[&jan_principal, &jan_minimizar])
            .build()
            .map_err(|_| ErroDesktop::Interno("Falha ao montar submenu Janela.".to_string()))?;

        let ajuda_atualizar =
            MenuItemBuilder::with_id(ID_MENU_VERIFICAR_ATUALIZACOES, "Verificar atualizações")
                .build(app)
                .map_err(|_| ErroDesktop::Interno("Falha ao criar item de Ajuda.".to_string()))?;
        let ajuda_diagnostico =
            MenuItemBuilder::with_id(ID_MENU_DIAGNOSTICO, "Sobre e diagnóstico")
                .build(app)
                .map_err(|_| {
                    ErroDesktop::Interno("Falha ao criar item Diagnóstico.".to_string())
                })?;
        let submenu_ajuda = SubmenuBuilder::new(app, "Ajuda")
            .items(&[&ajuda_atualizar, &ajuda_diagnostico])
            .build()
            .map_err(|_| ErroDesktop::Interno("Falha ao montar submenu Ajuda.".to_string()))?;

        let menu_app = MenuBuilder::new(app)
            .items(&[
                &submenu_arquivo,
                &submenu_editar,
                &submenu_janela,
                &submenu_ajuda,
            ])
            .build()
            .map_err(|_| ErroDesktop::Interno("Falha ao montar menu nativo.".to_string()))?;

        app.set_menu(menu_app)
            .map_err(|_| ErroDesktop::Interno("Falha ao registrar menu nativo.".to_string()))?;
    }

    app.on_menu_event(|app_handle, evento| match evento.id().as_ref() {
        ID_MENU_ABRIR => {
            focar_janela_principal(app_handle);
        }
        ID_MENU_PAINEL => painel::abrir_depois(app_handle),
        ID_MENU_VERIFICAR_ATUALIZACOES => {
            focar_janela_principal(app_handle);
            let _ = app_handle.emit(EVENTO_VERIFICAR_ATUALIZACOES, ());
        }
        #[cfg(target_os = "macos")]
        ID_MENU_DIAGNOSTICO => {
            focar_janela_principal(app_handle);
            let _ = app_handle.emit(EVENTO_ABRIR_DIAGNOSTICO, ());
        }
        #[cfg(target_os = "macos")]
        ID_MENU_MINIMIZAR => {
            if let Some(janela) = app_handle.get_webview_window("main") {
                let _ = janela.minimize();
            }
        }
        #[cfg(target_os = "macos")]
        ID_MENU_FECHAR_JANELA => {
            // Fecha somente janelas auxiliares focadas; para a principal, apenas minimiza ou oculta via SO.
            for (label, janela) in app_handle.webview_windows() {
                if label != "main" && janela.is_focused().unwrap_or(false) {
                    let _ = janela.close();
                    return;
                }
            }
        }
        ID_MENU_ENCERRAR => {
            // O mesmo caminho do "Sair" do menu: nada fecha por cima de alteração não salva.
            let app = app_handle.clone();
            tauri::async_runtime::spawn(async move {
                let impedem = atualizacao::sair(&app).await;
                if !impedem.is_empty() {
                    focar_janela_principal(&app);
                    let _ = app.emit_to("main", EVENTO_SAIDA_IMPEDIDA, impedem);
                }
            });
        }
        _ => {}
    });

    Ok(())
}

/// Comportamento estilo Discord: fechar a janela principal no "X" oculta para a bandeja
/// (sai da barra de tarefas e continua ativo em segundo plano até clicar em "Sair do Overtraining").
pub(crate) fn ligar_janela_principal(janela: &WebviewWindow) {
    let app_handle = janela.app_handle().clone();
    let janela_ref = janela.clone();
    janela.on_window_event(move |evento| {
        // Sem a principal o painel não tem quem busque, e seguraria o programa aberto.
        if matches!(evento, WindowEvent::Destroyed) {
            painel::destruir(&app_handle);
        }
        if let WindowEvent::CloseRequested { api, .. } = evento
            && let Some(estado) = app_handle.try_state::<EstadoSistema>()
            && estado.deve_ocultar_ao_fechar()
        {
            api.prevent_close();
            let _ = janela_ref.hide();
            emitir_visibilidade_janela_principal(&app_handle, false);
        }
    });
}

#[tauri::command]
pub fn sistema_definir_segundo_plano(estado: State<'_, EstadoSistema>, ativo: bool) -> bool {
    estado.definir_segundo_plano(ativo);
    ativo
}

/// Devolve os títulos das janelas que seguraram a saída; vazio, o aplicativo está fechando.
#[tauri::command]
pub async fn sistema_encerrar_app(app: AppHandle) -> Vec<String> {
    atualizacao::sair(&app).await
}

// ---- Comandos Tauri ----

#[tauri::command]
pub fn sistema_abrir_link_externo(app: AppHandle, url: String) -> Result<(), ErroDesktop> {
    let url_validada = validar_url_externa(&url)?;
    app.opener()
        .open_url(url_validada.as_str(), None::<&str>)
        .map_err(|_| {
            ErroDesktop::Interno("Não foi possível abrir o link no navegador padrão.".to_string())
        })
}

#[tauri::command]
pub fn sistema_notificar(
    app: AppHandle,
    estado: State<'_, EstadoSistema>,
    chave: String,
    titulo: Option<String>,
    corpo: Option<String>,
) -> Result<ResultadoNotificacao, ErroDesktop> {
    let chave_limpa = chave.trim();
    if chave_limpa.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Chave de deduplicação da notificação é obrigatória.".to_string(),
        ));
    }

    if !estado.registrar_notificacao_se_permitida(
        chave_limpa,
        Instant::now(),
        JANELA_DEDUPLICACAO_NOTIFICACAO,
    ) {
        return Ok(ResultadoNotificacao {
            enviada: false,
            deduplicada: true,
            guardada: false,
        });
    }

    let titulo_seguro = titulo
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(sanitizar_mensagem)
        .unwrap_or_else(|| "Overtraining".to_string());

    let corpo_seguro = corpo
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(sanitizar_mensagem)
        .unwrap_or_else(|| "Você tem uma nova atualização no Overtraining.".to_string());

    // Guardado para o fim do foco, o aviso aparece inteiro dentro do programa; o olho vale para a notificação.
    if crate::relogio::guardar_aviso(&app, &titulo_seguro, &corpo_seguro) {
        return Ok(ResultadoNotificacao {
            enviada: false,
            deduplicada: false,
            guardada: true,
        });
    }

    let corpo_seguro = if painel::nomes_escondidos(&app) {
        "Abra o Overtraining para ver.".to_string()
    } else {
        corpo_seguro
    };
    mostrar_notificacao(&app, &titulo_seguro, &corpo_seguro, false)?;

    Ok(ResultadoNotificacao {
        enviada: true,
        deduplicada: false,
        guardada: false,
    })
}

/// A notificação do computador, sem deduplicar: quem chama já sabe que é uma vez só. No Windows ela é muda (o som do
/// relógio é dele); no macOS leva o som do sistema quando `com_som`.
pub(crate) fn mostrar_notificacao(
    app: &AppHandle,
    titulo: &str,
    corpo: &str,
    com_som: bool,
) -> Result<(), ErroDesktop> {
    let mut aviso = app.notification().builder().title(titulo).body(corpo);
    if cfg!(target_os = "macos") && com_som {
        aviso = aviso.sound("Glass");
    }
    aviso.show().map_err(|_| {
        ErroDesktop::Interno("Não foi possível exibir a notificação do sistema.".to_string())
    })
}

#[tauri::command]
pub fn sistema_gerar_diagnostico(
    app: AppHandle,
    config: State<'_, ConfigDesktop>,
) -> DiagnosticoDesktop {
    construir_diagnostico_sanitizado(
        &app.package_info().version.to_string(),
        std::env::consts::OS,
        std::env::consts::ARCH,
        config.ambiente,
    )
}

/// Aberto de dentro do .dmg, de Downloads ou da cópia temporária que o macOS faz de app baixado (App Translocation).
fn fora_de_aplicativos(executavel: &Path) -> bool {
    executavel.starts_with("/Volumes")
        || executavel.components().any(|parte| {
            matches!(
                parte.as_os_str().to_str(),
                Some("AppTranslocation" | "Downloads")
            )
        })
}

/// Só no macOS; no Windows é sempre `false`. `cfg!` e não `#[cfg]`: o Windows também compila e testa.
pub fn executando_fora_de_aplicativos() -> bool {
    cfg!(target_os = "macos")
        && std::env::current_exe().is_ok_and(|executavel| fora_de_aplicativos(&executavel))
}

/// Só no macOS: fora de Aplicativos a atualização automática não consegue trocar o aplicativo.
pub fn avisar_se_fora_de_aplicativos(app: &AppHandle) {
    if executando_fora_de_aplicativos() {
        app.dialog()
            .message(
                "Feche o Overtraining, arraste-o para a pasta Aplicativos e abra de lá. \
                 Aqui onde está, ele não consegue se atualizar.",
            )
            .title("Mova o Overtraining para Aplicativos")
            .kind(MessageDialogKind::Warning)
            .show(|_| {});
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valida_url_externa_aceitando_apenas_https_seguro() {
        let valida =
            validar_url_externa("https://overtraining.app/ajuda").expect("HTTPS deve ser aceito");
        assert_eq!(valida.as_str(), "https://overtraining.app/ajuda");

        assert!(validar_url_externa("file:///C:/Windows/System32/cmd.exe").is_err());
        assert!(validar_url_externa("javascript:alert(1)").is_err());
        assert!(validar_url_externa("data:text/html,<h1>x</h1>").is_err());
        assert!(validar_url_externa("http://inseguro.com").is_err());
        assert!(validar_url_externa("cmd:/c calc").is_err());
        assert!(validar_url_externa("https://usuario:senha@overtraining.app").is_err());
        assert!(validar_url_externa("").is_err());
    }

    #[test]
    fn deduplica_notificacoes_dentro_da_janela_de_tempo() {
        let estado = EstadoSistema::novo();
        let inicio = Instant::now();
        let janela = Duration::from_secs(60);

        assert!(estado.registrar_notificacao_se_permitida("sync-conflito", inicio, janela));
        assert!(!estado.registrar_notificacao_se_permitida(
            "sync-conflito",
            inicio + Duration::from_secs(30),
            janela
        ));
        // Chave diferente continua permitida.
        assert!(estado.registrar_notificacao_se_permitida(
            "atualizacao-pronta",
            inicio + Duration::from_secs(30),
            janela
        ));
        // Após expirar a janela de 60s, a mesma chave volta a ser permitida.
        assert!(estado.registrar_notificacao_se_permitida(
            "sync-conflito",
            inicio + Duration::from_secs(61),
            janela
        ));
    }

    #[test]
    fn diagnostico_nao_contem_caminhos_pessoais_nem_segredos() {
        let diag = construir_diagnostico_sanitizado(
            "0.1.0",
            std::env::consts::OS,
            std::env::consts::ARCH,
            AmbienteDesktop::Producao,
        );

        let minusculo = diag.resumo_texto.to_ascii_lowercase();
        assert!(diag.resumo_texto.contains("Overtraining Desktop v0.1.0"));
        assert!(!minusculo.contains("c:\\users\\"));
        assert!(!minusculo.contains("/users/"));
        assert!(!minusculo.contains("/home/"));
        assert!(!minusculo.contains("bearer "));
        assert!(!minusculo.contains("token="));
    }

    #[test]
    fn so_avisa_para_mover_quando_aberto_fora_de_aplicativos() {
        for fora in [
            "/Volumes/Overtraining/Overtraining.app/Contents/MacOS/overtraining-desktop",
            "/private/var/folders/ab/T/AppTranslocation/123/d/Overtraining.app/Contents/MacOS/x",
            "/Users/pessoa/Downloads/Overtraining.app/Contents/MacOS/x",
        ] {
            assert!(fora_de_aplicativos(Path::new(fora)), "{fora}");
        }
        for dentro in [
            "/Applications/Overtraining.app/Contents/MacOS/x",
            "/Users/pessoa/Applications/Overtraining.app/Contents/MacOS/x",
        ] {
            assert!(!fora_de_aplicativos(Path::new(dentro)), "{dentro}");
        }
    }

    #[test]
    fn marcar_encerramento_desativa_ocultacao_na_bandeja() {
        let estado = EstadoSistema::novo();
        assert!(estado.deve_ocultar_ao_fechar());
        estado.marcar_encerramento();
        assert!(!estado.deve_ocultar_ao_fechar());
    }
}
