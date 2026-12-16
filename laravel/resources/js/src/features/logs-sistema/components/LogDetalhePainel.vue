<script setup lang="ts">
import { computed } from 'vue'
import type { LogSistemaDetalhe } from '../types/logSistema'

const props = defineProps<{
  open: boolean
  isLoading: boolean
  erro: string
  log: LogSistemaDetalhe | null
}>()

defineEmits<{
  close: []
}>()

const camposAlterados = computed(() => {
  const atual = props.log?.atributos_modificados
  if (!atual) return []

  const novos = (atual.attributes ?? atual) as Record<string, unknown>
  const antigos = (atual.old ?? {}) as Record<string, unknown>

  if (!novos || typeof novos !== 'object') return []

  return Object.keys(novos).map((campo) => ({
    campo,
    novo: formatarValor(novos[campo]),
    antigo: campo in antigos ? formatarValorAnterior(antigos[campo]) : '—',
  }))
})

const temAntigos = computed(() => {
  const atual = props.log?.atributos_modificados
  return !!(atual && 'old' in atual)
})

const identificadorResumo = computed(() => {
  const ident = props.log?.identificador
  if (!ident) return null

  const partes: string[] = []

  if (ident.transformador_serial) {
    partes.push(`Transformador ${ident.transformador_serial}`)
  } else if (ident.transformador_id) {
    partes.push(`Transformador #${ident.transformador_id}`)
  }

  if (ident.comutador_id) partes.push(`Comutador #${ident.comutador_id}`)
  if (ident.subestacao_id) partes.push(String(ident.nome ?? `Subestação #${ident.subestacao_id}`))
  if (ident.empresa_id) {
    const nome = ident.nome ? String(ident.nome) : `Empresa #${ident.empresa_id}`
    partes.push(ident.codigo ? `${nome} (${ident.codigo})` : nome)
  }
  if (ident.data_amostra) partes.push(`Amostra ${ident.data_amostra}`)

  if (!partes.length && ident.id) partes.push(`#${ident.id}`)

  return partes.length ? partes.join(' · ') : null
})

function formatarValor(valor: unknown): string {
  if (valor === null || valor === undefined) return '—'
  if (typeof valor === 'object') return JSON.stringify(valor)
  return String(valor)
}

function formatarValorAnterior(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '(vazio)'
  if (typeof valor === 'object') return JSON.stringify(valor)
  return String(valor)
}
</script>

<template>
  <Teleport to="body">
    <transition name="slide-up">
      <div v-if="open" class="log-painel-overlay">
        <div class="log-painel">
          <div class="log-painel-head">
            <h3>Detalhe do Log</h3>
            <button type="button" class="close-btn" aria-label="Fechar" @click="$emit('close')">✕</button>
          </div>

          <div class="log-painel-body">
            <p v-if="isLoading" class="feedback">Carregando...</p>
            <p v-else-if="erro" class="feedback erro">{{ erro }}</p>

            <template v-else-if="log">
              <dl class="log-info">
                <div>
                  <dt>Nome do Log</dt>
                  <dd>{{ log.nome_log_label || log.nome_log || '—' }}</dd>
                </div>
                <div v-if="identificadorResumo">
                  <dt>{{ log.identificador?.label || 'Registro' }}</dt>
                  <dd>{{ identificadorResumo }}</dd>
                </div>
                <div>
                  <dt>Evento</dt>
                  <dd>{{ log.evento || '—' }}</dd>
                </div>
                <div>
                  <dt>Usuário</dt>
                  <dd>{{ log.usuario || '—' }}</dd>
                </div>
                <div>
                  <dt>Data do Evento</dt>
                  <dd>{{ log.data_evento || '—' }}</dd>
                </div>
                <div class="span-2">
                  <dt>Mensagem do Evento</dt>
                  <dd>{{ log.mensagem_evento || '—' }}</dd>
                </div>
              </dl>

              <div v-if="camposAlterados.length" class="log-alteracoes">
                <h4>Atributos Modificados</h4>
                <div class="alteracoes-scroll">
                  <table class="alteracoes-table">
                    <thead>
                      <tr>
                        <th>Campo</th>
                        <th v-if="temAntigos">Valor Anterior</th>
                        <th>Valor {{ temAntigos ? 'Novo' : '' }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="item in camposAlterados" :key="item.campo">
                        <td class="campo-nome">{{ item.campo }}</td>
                        <td v-if="temAntigos" class="valor-antigo">{{ item.antigo }}</td>
                        <td class="valor-novo">{{ item.novo }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div v-if="log.propriedades && Object.keys(log.propriedades).length" class="log-alteracoes">
                <h4>Propriedades</h4>
                <pre class="json-block">{{ JSON.stringify(log.propriedades, null, 2) }}</pre>
              </div>
            </template>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.log-painel-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: flex-end;
}

.log-painel {
  width: 100%;
  height: 100%;
  background: #fff;
  display: flex;
  flex-direction: column;
  box-shadow: 0 -20px 50px rgba(15, 23, 42, 0.25);
}

.log-painel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  background: #cfcfcf;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}

.log-painel-head h3 {
  margin: 0;
  font-size: 16px;
  color: #0f172a;
}

.close-btn {
  border: none;
  background: transparent;
  font-size: 18px;
  cursor: pointer;
  color: #0f172a;
  line-height: 1;
  padding: 4px 8px;
}

.log-painel-body {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.feedback {
  font-size: 13px;
  color: rgba(15, 23, 42, 0.6);
}

.feedback.erro { color: #dc2626; }

.log-info {
  display: grid;
  grid-template-columns: repeat(2, minmax(220px, 1fr));
  gap: 16px 32px;
  margin: 0 0 28px;
}

.log-info .span-2 { grid-column: 1 / -1; }

.log-info dt {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(15, 23, 42, 0.5);
  margin-bottom: 4px;
}

.log-info dd {
  margin: 0;
  font-size: 14px;
  color: #0f172a;
  word-break: break-word;
}

.log-alteracoes { margin-bottom: 28px; }

.log-alteracoes h4 {
  font-size: 13px;
  color: rgba(15, 23, 42, 0.7);
  margin: 0 0 10px;
}

.alteracoes-scroll {
  overflow-x: auto;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
}

.alteracoes-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.alteracoes-table th {
  text-align: left;
  padding: 10px 12px;
  background: #64748b;
  color: #fff;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.alteracoes-table td {
  padding: 10px 12px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
}

.campo-nome { font-weight: 600; color: #0f172a; }
.valor-antigo { color: #dc2626; }
.valor-novo { color: #15803d; }

.json-block {
  background: rgba(15, 23, 42, 0.04);
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  padding: 14px;
  font-size: 12px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.28s ease, opacity 0.28s ease;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
  opacity: 0.6;
}
</style>
