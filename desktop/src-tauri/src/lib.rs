pub mod arquivos;
pub mod atualizacao;
pub mod banco;
pub mod capa;
pub mod config;
pub mod erro;
pub mod inicio;
pub mod janelas;
pub mod musica;
pub mod painel;
pub mod relogio;
pub mod relogio_motor;
pub mod sessao;
pub mod sistema;
pub mod verificacao;

use serde::Serialize;
use tauri::ipc::Invoke;
use tauri::{AppHandle, Manager, RunEvent, State};
use tauri_plugin_autostart::MacosLauncher;

use crate::arquivos::{
    EstadoArquivos, arquivos_cancelar, arquivos_ler_bloco, arquivos_mostrar_na_pasta,
    arquivos_otimizar_imagem, arquivos_salvar_como, arquivos_selecionar,
};
use crate::atualizacao::{
    atualizacao_adiar, atualizacao_definir_canal, atualizacao_estado, atualizacao_instalar_agora,
    atualizacao_instalar_ao_sair, atualizacao_janela_pronta, atualizacao_verificar,
};
use crate::banco::{
    EstadoBanco, banco_abrir_conta, banco_apagar_conta, banco_apagar_sem_pendencia,
    banco_backup_pre_migracao, banco_fechar_conta, banco_fila_atualizar_estado, banco_fila_listar,
    banco_fila_resumo, banco_kv_gravar, banco_kv_ler, banco_kv_listar_chaves, banco_kv_remover,
    banco_rascunho_ler, banco_rascunho_listar, banco_rascunho_salvar,
    banco_registrar_autorizacao_online, banco_situacao_em_disco, banco_so_na_memoria,
    banco_verificar_desbloqueio_offline,
};
use crate::config::{AmbienteDesktop, ConfigDesktop};
use crate::erro::ErroDesktop;
use crate::inicio::{inicio_abrir_agora, inicio_primeiro_desenho, inicio_principal_pronta};
use crate::janelas::{
    EstadoJanelas, aba_consumir_handoff, aba_destacar_para_janela, aba_transferir_para_janela,
    abrir_janela_auxiliar, adquirir_lock_edicao, fechar_janela_atual, focar_janela,
    janela_alternar_maximizar, janela_alternar_tela_cheia, janela_definir_zoom,
    janela_estado_chrome, janela_fechar, janela_iniciar_arraste, janela_minimizar,
    janelas_listar_alvos_encaixe, liberar_lock_edicao, propagar_atualizacao_dados,
};
use crate::musica::{musica_agir, musica_ler};
use crate::painel::{
    painel_abrir, painel_abrir_principal, painel_ajustar, painel_fechar, painel_ler, painel_limpar,
    painel_pedir, painel_publicar, painel_responder,
};
use crate::relogio::{EstadoRelogio, relogio_abrir, relogio_agir};
use crate::sessao::{
    EstadoSessao, sessao_configurar_api_url, sessao_definir_tokens, sessao_encerrar, sessao_estado,
    sessao_renovar, sessao_requisicao_api,
};
use crate::sistema::{
    EstadoSistema, avisar_se_fora_de_aplicativos, configurar_bandeja_e_menu,
    focar_janela_principal, sistema_abrir_link_externo, sistema_definir_segundo_plano,
    sistema_encerrar_app, sistema_gerar_diagnostico, sistema_notificar,
};
use crate::verificacao::{
    verificacao_humana_cancelar, verificacao_humana_posicionar, verificacao_humana_resolver,
};

/// Informações básicas do ambiente desktop expostas ao frontend.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoAmbienteDesktop {
    pub versao_app: String,
    pub sistema_operacional: String,
    pub arquitetura: String,
    pub ambiente: AmbienteDesktop,
    pub url_api: String,
    pub em_desenvolvimento: bool,
}

#[tauri::command]
fn obter_info_ambiente(app: AppHandle, config: State<'_, ConfigDesktop>) -> InfoAmbienteDesktop {
    InfoAmbienteDesktop {
        versao_app: app.package_info().version.to_string(),
        sistema_operacional: std::env::consts::OS.to_string(),
        arquitetura: std::env::consts::ARCH.to_string(),
        ambiente: config.ambiente,
        url_api: config.url_api.clone(),
        em_desenvolvimento: cfg!(debug_assertions) || config.ambiente.eh_dev(),
    }
}

#[tauri::command]
fn ping_desktop() -> &'static str {
    "pong"
}

/// Ponto de entrada principal da aplicação Tauri.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn executar() {
    let estado_banco = EstadoBanco::novo();
    let estado_janelas = EstadoJanelas::novo();
    let estado_arquivos = EstadoArquivos::novo();
    let estado_sistema = EstadoSistema::novo();
    let comandos: fn(Invoke) -> bool = tauri::generate_handler![
        obter_info_ambiente,
        ping_desktop,
        inicio_abrir_agora,
        inicio_primeiro_desenho,
        inicio_principal_pronta,
        sessao_requisicao_api,
        sessao_renovar,
        sessao_estado,
        sessao_definir_tokens,
        sessao_encerrar,
        sessao_configurar_api_url,
        banco_abrir_conta,
        banco_fechar_conta,
        banco_apagar_conta,
        banco_situacao_em_disco,
        banco_apagar_sem_pendencia,
        banco_kv_ler,
        banco_kv_gravar,
        banco_kv_remover,
        banco_kv_listar_chaves,
        banco_rascunho_salvar,
        banco_rascunho_ler,
        banco_rascunho_listar,
        banco_fila_listar,
        banco_fila_atualizar_estado,
        banco_fila_resumo,
        banco_so_na_memoria,
        banco_registrar_autorizacao_online,
        banco_verificar_desbloqueio_offline,
        banco_backup_pre_migracao,
        relogio_abrir,
        relogio_agir,
        abrir_janela_auxiliar,
        focar_janela,
        fechar_janela_atual,
        adquirir_lock_edicao,
        liberar_lock_edicao,
        propagar_atualizacao_dados,
        janela_iniciar_arraste,
        janela_alternar_maximizar,
        janela_minimizar,
        janela_fechar,
        janela_definir_zoom,
        janela_alternar_tela_cheia,
        janela_estado_chrome,
        aba_destacar_para_janela,
        aba_consumir_handoff,
        aba_transferir_para_janela,
        janelas_listar_alvos_encaixe,
        arquivos_selecionar,
        arquivos_ler_bloco,
        arquivos_cancelar,
        arquivos_salvar_como,
        arquivos_mostrar_na_pasta,
        arquivos_otimizar_imagem,
        sistema_abrir_link_externo,
        sistema_definir_segundo_plano,
        sistema_encerrar_app,
        sistema_notificar,
        sistema_gerar_diagnostico,
        atualizacao_estado,
        atualizacao_verificar,
        atualizacao_instalar_agora,
        atualizacao_adiar,
        atualizacao_instalar_ao_sair,
        atualizacao_definir_canal,
        atualizacao_janela_pronta,
        verificacao_humana_resolver,
        verificacao_humana_posicionar,
        verificacao_humana_cancelar,
        painel_abrir,
        painel_fechar,
        painel_ler,
        painel_ajustar,
        painel_publicar,
        painel_limpar,
        painel_pedir,
        painel_responder,
        painel_abrir_principal,
        musica_ler,
        musica_agir,
    ];

    tauri::Builder::default()
        .manage(estado_banco)
        .manage(estado_janelas)
        .manage(estado_arquivos)
        .manage(estado_sistema)
        .manage(EstadoRelogio::novo())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focar_janela_principal(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            // Antes de tudo (preferências, cofre, bandeja e WebView2): a marca já na tela. Depois da instância única,
            // que é um plugin e já encerrou a segunda abertura.
            let capa = capa::mostrar();
            let identificador = app.config().identifier.as_str();
            let config =
                ConfigDesktop::carregar_com_identificador(identificador).map_err(|erro| {
                    Box::new(std::io::Error::other(erro.mensagem_segura()))
                        as Box<dyn std::error::Error>
                })?;
            let estado_sessao = EstadoSessao::novo(&config).map_err(|erro| {
                Box::new(std::io::Error::other(erro.mensagem_segura()))
                    as Box<dyn std::error::Error>
            })?;
            app.manage(config);
            app.manage(estado_sessao);
            atualizacao::iniciar(app.handle()).map_err(|erro| {
                Box::new(std::io::Error::other(erro.mensagem_segura()))
                    as Box<dyn std::error::Error>
            })?;

            painel::iniciar(app.handle());
            configurar_bandeja_e_menu(app).map_err(|erro| {
                Box::new(std::io::Error::other(erro.mensagem_segura()))
                    as Box<dyn std::error::Error>
            })?;
            avisar_se_fora_de_aplicativos(app.handle());
            inicio::iniciar(app.handle(), capa);
            relogio::iniciar(app.handle());
            Ok(())
        })
        .invoke_handler(move |invoke| {
            // A capability não cobre os comandos do aplicativo: o painel é barrado aqui.
            if !painel::comando_permitido(
                invoke.message.webview_ref().label(),
                invoke.message.command(),
            ) {
                invoke.resolver.reject(ErroDesktop::NaoAutorizado(
                    "Comando não permitido para esta janela.".to_string(),
                ));
                return true;
            }
            comandos(invoke)
        })
        .build(tauri::generate_context!())
        .expect("Erro ao executar o aplicativo desktop do Overtraining")
        .run(|app, evento| {
            // macOS: o X da principal só a oculta; o clique no ícone do Dock a traz de volta.
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = evento
                && app
                    .get_webview_window("main")
                    .is_some_and(|janela| !janela.is_visible().unwrap_or(false))
            {
                focar_janela_principal(app);
            }
            if let RunEvent::ExitRequested { code, api, .. } = evento {
                atualizacao::ao_pedir_saida(app, code, &api);
            }
        });
}
