package expo.modules.notificacaodotreino

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Fim do descanso: troca a fixa para "Hora da série" sem depender do JS. */
class FimDoDescansoReceiver : BroadcastReceiver() {
  override fun onReceive(contexto: Context, intent: Intent) {
    val json = intent.getStringExtra(NotificacaoFixa.EXTRA_JSON) ?: return
    // Treino concluído ou descartado: não ressuscita a notificação.
    if (!NotificacaoFixa.ativa(contexto)) return
    try {
      NotificacaoFixa.mostrar(contexto, json)
    } catch (e: Exception) {
      // Sem log: o JSON tem dado do aluno. A fixa segue como estava.
    }
  }
}

/** "+15 s" e "Pular descanso": a verdade do descanso é do JS, então só repassa o toque. */
class AcaoDoDescansoReceiver : BroadcastReceiver() {
  override fun onReceive(contexto: Context, intent: Intent) {
    val acao = intent.getStringExtra(NotificacaoFixa.EXTRA_ACAO) ?: return
    NotificacaoDoTreinoModule.ouvinte?.invoke(acao)
  }
}
