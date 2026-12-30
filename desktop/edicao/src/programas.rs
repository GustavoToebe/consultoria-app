//! Chama o FFmpeg e o whisper: caminho absoluto, lista de argumentos, sem shell, com prazo. No Windows os filhos morrem com o app.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::Erro;

pub struct Programas {
    pasta: PathBuf,
    /// Pasta de trabalho: é o diretório atual dos programas, para os argumentos levarem só nomes fixos.
    pub trabalho: PathBuf,
    pub medidas: Vec<Medida>,
    #[cfg(windows)]
    grupo: win::Grupo,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Medida {
    pub etapa: String,
    pub segundos: f64,
    pub pico_mb: u64,
}

impl Programas {
    pub fn novo(pasta: &Path, trabalho: &Path) -> Result<Self, Erro> {
        let pasta = pasta.canonicalize().map_err(|_| Erro::Programa("ffmpeg"))?;
        let mut eu = Self {
            pasta,
            trabalho: trabalho.to_path_buf(),
            medidas: Vec::new(),
            #[cfg(windows)]
            grupo: win::Grupo::novo().ok_or(Erro::Programa("ffmpeg"))?,
        };
        let versao = eu.rodar("ffmpeg", "licença", &["-hide_banner", "-version"], Duration::from_secs(30))?;
        if !licenca_serve(&String::from_utf8_lossy(&versao)) {
            return Err(Erro::Programa("ffmpeg"));
        }
        Ok(eu)
    }

    pub fn pasta(&self) -> &Path {
        &self.pasta
    }

    pub fn rodar<S: AsRef<std::ffi::OsStr>>(
        &mut self,
        programa: &'static str,
        etapa: &str,
        args: &[S],
        prazo: Duration,
    ) -> Result<Vec<u8>, Erro> {
        let exe = self.pasta.join(format!("{programa}{}", std::env::consts::EXE_SUFFIX));
        let inicio = Instant::now();
        let mut comando = Command::new(exe);
        comando
            .args(args)
            .current_dir(&self.trabalho)
            // Sem isto o FFmpeg procura um arquivo de fontes do sistema e reclama a cada chamada.
            .env("FONTCONFIG_FILE", "nul")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            // A saída de erro traz caminho e nome de arquivo: não é lida nem guardada. No teste, vai para a tela.
            .stderr(if cfg!(debug_assertions) { Stdio::inherit() } else { Stdio::null() });
        let mut filho = comando.spawn().map_err(|_| Erro::Programa(programa))?;
        #[cfg(windows)]
        self.grupo.prender(&filho);
        let mut saida = filho.stdout.take().ok_or(Erro::Programa(programa))?;
        let leitor = std::thread::spawn(move || {
            let mut tudo = Vec::new();
            saida.read_to_end(&mut tudo).map(|_| tudo)
        });
        let estado = loop {
            if let Some(estado) = filho.try_wait()? {
                break estado;
            }
            if inicio.elapsed() > prazo {
                let _ = filho.kill();
                let _ = filho.wait();
                return Err(Erro::Prazo(programa));
            }
            std::thread::sleep(Duration::from_millis(20));
        };
        let pico_mb = pico_de_memoria(&filho) / (1024 * 1024);
        let tudo = leitor.join().map_err(|_| Erro::Falhou(programa, None))??;
        let segundos = inicio.elapsed().as_secs_f64();
        match self.medidas.last_mut() {
            Some(m) if m.etapa == etapa => {
                m.segundos += segundos;
                m.pico_mb = m.pico_mb.max(pico_mb);
            }
            _ => self.medidas.push(Medida { etapa: etapa.to_string(), segundos, pico_mb }),
        }
        if estado.success() { Ok(tudo) } else { Err(Erro::Falhou(programa, estado.code())) }
    }
}

/// Só a variante LGPL: nada de parte GPL nem "nonfree".
pub fn licenca_serve(versao: &str) -> bool {
    versao.contains("configuration:") && !versao.contains("--enable-gpl") && !versao.contains("--enable-nonfree")
}

#[cfg(windows)]
fn pico_de_memoria(filho: &Child) -> u64 {
    win::pico(filho)
}

/// shortcut: sem medida fora do Windows; trocar quando a prova rodar no Mac.
#[cfg(not(windows))]
fn pico_de_memoria(_: &Child) -> u64 {
    0
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;

    type Alca = *mut c_void;
    const LIMITE_ESTENDIDO: i32 = 9;
    const MORRER_AO_FECHAR: u32 = 0x2000;

    #[repr(C)]
    #[derive(Default)]
    struct Memoria {
        tamanho: u32,
        faltas: u32,
        pico: usize,
        resto: [usize; 7],
    }

    #[repr(C)]
    #[derive(Default)]
    struct Limites {
        tempo_processo: i64,
        tempo_grupo: i64,
        marcas: u32,
        minimo: usize,
        maximo: usize,
        ativos: u32,
        afinidade: usize,
        prioridade: u32,
        escala: u32,
        leitura_escrita: [u64; 6],
        memoria: [usize; 4],
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn K32GetProcessMemoryInfo(processo: Alca, memoria: *mut Memoria, tamanho: u32) -> i32;
        fn CreateJobObjectW(seguranca: *const c_void, nome: *const u16) -> Alca;
        fn SetInformationJobObject(grupo: Alca, classe: i32, dados: *const c_void, tamanho: u32) -> i32;
        fn AssignProcessToJobObject(grupo: Alca, processo: Alca) -> i32;
        fn CloseHandle(alca: Alca) -> i32;
    }

    pub struct Grupo(Alca);

    impl Grupo {
        /// O sistema fecha o grupo quando o app morre, mesmo à força, e encerra os filhos presos a ele.
        pub fn novo() -> Option<Self> {
            let limites = Limites { marcas: MORRER_AO_FECHAR, ..Default::default() };
            // SAFETY: estrutura do tamanho informado e alça conferida antes do uso.
            unsafe {
                let grupo = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                if grupo.is_null() {
                    return None;
                }
                let eu = Self(grupo);
                let tamanho = size_of::<Limites>() as u32;
                (SetInformationJobObject(grupo, LIMITE_ESTENDIDO, (&raw const limites).cast(), tamanho) != 0).then_some(eu)
            }
        }

        pub fn prender(&self, filho: &Child) {
            // SAFETY: as duas alças estão abertas. Falhar só perde a limpeza automática.
            unsafe { AssignProcessToJobObject(self.0, filho.as_raw_handle()) };
        }
    }

    impl Drop for Grupo {
        fn drop(&mut self) {
            // SAFETY: alça criada em `novo` e fechada uma vez só.
            unsafe { CloseHandle(self.0) };
        }
    }

    pub fn pico(filho: &Child) -> u64 {
        let mut m = Memoria { tamanho: size_of::<Memoria>() as u32, ..Default::default() };
        // SAFETY: o processo já terminou, mas a alça segue aberta em `Child`.
        unsafe { K32GetProcessMemoryInfo(filho.as_raw_handle(), &mut m, m.tamanho) };
        m.pico as u64
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_aceita_a_variante_lgpl() {
        assert!(licenca_serve("ffmpeg version x\nconfiguration: --enable-version3 --disable-libx264"));
        assert!(!licenca_serve("configuration: --enable-gpl --enable-version3"));
        assert!(!licenca_serve("configuration: --enable-nonfree"));
        assert!(!licenca_serve(""));
    }
}
