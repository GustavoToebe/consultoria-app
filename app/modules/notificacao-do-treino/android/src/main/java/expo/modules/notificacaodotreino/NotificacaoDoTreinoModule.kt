package expo.modules.notificacaodotreino

import android.content.Context
import android.content.Intent
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NotificacaoDoTreinoModule : Module() {
  private val contexto: Context
    get() = requireNotNull(appContext.reactContext) { "Contexto do app indisponível" }.applicationContext

  private val aoTocar: (String) -> Unit = { acao -> sendEvent("aoTocar", bundleOf("acao" to acao)) }

  override fun definition() = ModuleDefinition {
    Name("NotificacaoDoTreino")
    Events("aoTocar")

    // "+15 s" e "Pular descanso" chegam por broadcast; sem o módulo vivo (JS morto) o toque se perde (D5).
    OnCreate { ouvinte = aoTocar }
    OnDestroy { if (ouvinte === aoTocar) ouvinte = null }

    Function("mostrar") { json: String -> NotificacaoFixa.mostrar(contexto, json) }
    Function("remover") { NotificacaoFixa.remover(contexto) }

    // Partida a frio: o toque que abriu o app vem no intent da activity.
    Function<String?>("acaoDeAbertura") { tirarAcao(appContext.currentActivity?.intent) }

    // App já aberto: a activity é singleTask e recebe o toque aqui.
    OnNewIntent { intent -> tirarAcao(intent)?.let(aoTocar) }
  }

  companion object {
    @Volatile
    var ouvinte: ((String) -> Unit)? = null
  }
}

/** Lê e limpa a ação, para não repetir o toque ao recriar a activity. */
private fun tirarAcao(intent: Intent?): String? {
  val acao = intent?.getStringExtra(NotificacaoFixa.EXTRA_ACAO) ?: return null
  intent.removeExtra(NotificacaoFixa.EXTRA_ACAO)
  return acao
}
