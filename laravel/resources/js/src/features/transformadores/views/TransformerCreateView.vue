<script setup lang="ts">
import { computed } from 'vue'
import { router, useForm, usePage } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import SubestacaoAutocomplete from '@/core/components/SubestacaoAutocomplete.vue'
import { OLEOS_FLUIDOS, REFRIGERACOES } from '../constants'
import { ref } from 'vue'

const props = withDefaults(
  defineProps<{
    isDemoMode?: boolean
    dashboardUrl?: string
    storeUrl?: string
    importUrl?: string
  }>(),
  {
    isDemoMode: import.meta.env.VITE_DEMO_MODE === 'true',
    dashboardUrl: '/dashboard',
    storeUrl: '/transformadores',
    importUrl: '/api/transformadores/lote',
  }
)

const page = usePage()
const importarModalOpen = ref(false)
const localSuccess = ref('')

const flashSuccess = computed(() => {
  const flash = (page.props.flash as Record<string, string> | undefined) ?? {}
  return localSuccess.value || flash.success || ''
})

const form = useForm({
  serial: '',
  equipamento: '',
  t_primaria: '',
  t_secundaria: '',
  tag: '',
  subestacao_nome: '',
  unidade: '',
  potencia: '',
  fabricante: '',
  ano_fabricacao: '',
  comutador: '',
  operando: '',
  selado: '',
  oleo_fluido: '',
  refrigeracao: '',
  volume: '',
  carregamento: '',
  reserva_institucional: '',
  reserva_local: '',
  tempo_reposicao: '',
  custo_falha: '',
  severidade: '',
  latitude: '',
  longitude: '',
})

const formErrorMessage = computed(() => {
  const values = Object.values(form.errors).filter(Boolean)
  return values.length ? values.join(' | ') : ''
})

function voltarAoPainel() {
  router.visit(props.dashboardUrl)
}

function salvarNovoTransformador() {
  if (form.processing) return
  localSuccess.value = ''
  form.clearErrors()

  form
    .transform((data) =>
      Object.fromEntries(Object.entries(data).filter(([, value]) => value !== ''))
    )
    .post(props.storeUrl, {
      preserveScroll: true,
      onSuccess: () => {
        localSuccess.value = props.isDemoMode
          ? 'Cadastro simulado com sucesso. No modo demonstração, os dados não são gravados.'
          : 'Transformador cadastrado com sucesso.'
        form.reset()
      },
    })
}
</script>

<template>
  <div class="create-page">
    <SideMenu />
    <main class="create-content">
      <AppHeader
        eyebrow="CADASTRO DE EQUIPAMENTOS"
        title="Adicionar Transformador"
        subtitle="Preencha os dados do equipamento para cadastrar um novo transformador."
        :action="{ label: 'Voltar ao Painel', onClick: voltarAoPainel }"
      />
      <form class="create-card" @submit.prevent="salvarNovoTransformador">
        <div class="form-heading">
          <div>
            <h2>Dados do transformador</h2>
            <p class="hint">Os campos com * são obrigatórios.</p>
          </div>
          <button
            type="button"
            class="modal-btn secondary"
            :disabled="form.processing"
            @click="importarModalOpen = true"
          >
            Importar CSV
          </button>
        </div>

        <p v-if="flashSuccess" class="success-message" role="status">{{ flashSuccess }}</p>

        <fieldset :disabled="form.processing">
          <div class="modal-grid">
            <!-- Linha 1: identificação -->
            <label>
              <span>Serial <span class="field-required">*</span></span>
              <input required v-model="form.serial" type="text" maxlength="30" placeholder="Ex: TRF-001" />
            </label>
            <label>
              <span>TAG</span>
              <input v-model="form.tag" type="text" maxlength="25" placeholder="Ex: TAG-001" />
            </label>
            <label>
              <span>Subestação</span>
              <SubestacaoAutocomplete v-model="form.subestacao_nome" placeholder="Ex: SE CENTRAL" />
            </label>

            <!-- Linha 2: especificações elétricas -->
            <label>
              <span>Equipamento <span class="field-required">*</span></span>
              <select required v-model="form.equipamento">
                <option value="">Selecione</option>
                <option value="TF">TF — Transformador de Força</option>
                <option value="RE">RE — Reator</option>
                <option value="TA">TA — Autotransformador</option>
              </select>
            </label>
            <label>
              <span>Tensão Primária <span class="field-required">*</span></span>
              <input required v-model="form.t_primaria" type="text" maxlength="15" placeholder="Ex: 138KV" />
            </label>
            <label>
              <span>Tensão Secundária <span v-if="form.equipamento === 'TF'" class="field-required">*</span></span>
              <input :required="form.equipamento === 'TF'" v-model="form.t_secundaria" type="text" maxlength="15" placeholder="Ex: 13.8KV" />
            </label>

            <!-- Linha 3: localização / potência -->
            <label>
              <span>Unidade</span>
              <input v-model="form.unidade" type="text" maxlength="30" placeholder="Ex: UNIDADE 01" />
            </label>
            <label>
              <span>Potência</span>
              <input v-model="form.potencia" type="text" maxlength="10" placeholder="Ex: 25000" />
            </label>
            <label>
              <span>Ano de Fabricação</span>
              <input v-model="form.ano_fabricacao" type="text" maxlength="4" placeholder="Ex: 2020" />
            </label>

            <!-- Linha 4: fabricante / fluido -->
            <label>
              <span>Fabricante</span>
              <input v-model="form.fabricante" type="text" maxlength="30" placeholder="Ex: WEG" />
            </label>
            <label>
              <span>Óleo / Fluido</span>
              <select v-model="form.oleo_fluido">
                <option value="">—</option>
                <option v-for="o in OLEOS_FLUIDOS" :key="o" :value="o">{{ o }}</option>
              </select>
            </label>
            <label>
              <span>Refrigeração</span>
              <select v-model="form.refrigeracao">
                <option value="">—</option>
                <option v-for="r in REFRIGERACOES" :key="r" :value="r">{{ r }}</option>
              </select>
            </label>

            <!-- Linha 5: volume / carga / comutador -->
            <label>
              <span>Volume (L)</span>
              <input v-model="form.volume" type="text" maxlength="7" placeholder="Ex: 12000" />
            </label>
            <label>
              <span>Carregamento (%)</span>
              <input v-model="form.carregamento" type="text" maxlength="6" placeholder="Ex: 75.0" />
            </label>
            <label>
              <span>Comutador</span>
              <select v-model="form.comutador">
                <option value="">—</option>
                <option value="SIM">SIM</option>
                <option value="NAO">NAO</option>
              </select>
            </label>

            <!-- Linha 6: status operacional -->
            <label>
              <span>Operando</span>
              <select v-model="form.operando">
                <option value="">—</option>
                <option value="SIM">SIM</option>
                <option value="NAO">NAO</option>
              </select>
            </label>
            <label>
              <span>Selado</span>
              <select v-model="form.selado">
                <option value="">—</option>
                <option value="SIM">SIM</option>
                <option value="NAO">NAO</option>
              </select>
            </label>

            <!-- Linha 7: reservas / severidade -->
            <label>
              <span>Reserva Institucional</span>
              <select v-model="form.reserva_institucional">
                <option value="">—</option>
                <option value="SIM">SIM</option>
                <option value="NAO">NAO</option>
              </select>
            </label>
            <label>
              <span>Reserva Local</span>
              <select v-model="form.reserva_local">
                <option value="">—</option>
                <option value="SIM">SIM</option>
                <option value="NAO">NAO</option>
              </select>
            </label>
            <label>
              <span>Severidade</span>
              <select v-model="form.severidade">
                <option value="">—</option>
                <option value="CATASTROFICO">CATASTROFICO</option>
                <option value="CRITICO">CRITICO</option>
                <option value="MARGINAL">MARGINAL</option>
                <option value="MINIMO">MINIMO</option>
                <option value="INSIGNIFICANTE">INSIGNIFICANTE</option>
              </select>
            </label>

            <!-- Linha 8: custos / prazo -->
            <label>
              <span>Tempo de Reposicao (dias)</span>
              <input v-model="form.tempo_reposicao" type="number" min="0" placeholder="Ex: 7" />
            </label>
            <label>
              <span>Custo de Falha (R$)</span>
              <input v-model="form.custo_falha" type="text" placeholder="Ex: 1234.56" />
            </label>

            <!-- Linha 9: coordenadas -->
            <label>
              <span>Latitude</span>
              <input v-model="form.latitude" type="text" placeholder="Ex: -23.5505" />
            </label>
            <label>
              <span>Longitude</span>
              <input v-model="form.longitude" type="text" placeholder="Ex: -46.6333" />
            </label>
          </div>
        </fieldset>

        <p v-if="formErrorMessage" class="modal-error" role="alert">{{ formErrorMessage }}</p>

        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" :disabled="form.processing" @click="voltarAoPainel">
            Cancelar
          </button>
          <button type="submit" class="modal-btn primary" :disabled="form.processing">
            {{ form.processing ? 'Salvando...' : 'Adicionar Transformador' }}
          </button>
        </div>
      </form>
    </main>

    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Transformadores"
      :endpoint="props.importUrl"
      arquivo-modelo="01-transformadores.csv"
      :cabecalho-csv="'serial,equipamento,comutador,oleo_fluido,ano_fabricacao,t_primaria,t_secundaria,potencia,fabricante,volume,refrigeracao,tag,subestacao,carregamento,operando,unidade,selado,reserva_institucional,reserva_local,tempo_reposicao,custo_falha,severidade,latitude,longitude'"
      @success="router.visit(props.dashboardUrl)"
    />
  </div>
</template>

<style scoped>
.create-page { min-height: 100vh; background: var(--app-bg-gradient); color: #0f172a; overflow-x: hidden; }
.create-content { padding: 32px 32px 60px 96px; }
.create-card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 20px; padding: 24px; box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08); }
h2 { margin: 0 0 8px; font-size: 20px; }
.form-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; }
.hint { margin: 0; font-size: 13px; color: #657087; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.success-message { padding: 14px; border-radius: 10px; background: #eefaf1; color: #176734; }
.modal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}
.modal-grid label {
  display: grid;
  gap: 6px;
}
.modal-grid label span {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
  font-weight: 600;
}
.modal-grid input,
.modal-grid select {
  width: 100%;
  min-width: 0;
  height: 42px;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
}
.field-required {
  color: #c0392b;
  margin-left: 2px;
}
.modal-error {
  margin: 10px 0 0;
  font-size: 12px;
  color: #c0392b;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 8px 12px;
}
.modal-actions {
  margin-top: 28px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.modal-btn {
  height: 42px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}
.modal-btn.primary {
  background: #1e4e8b;
  color: #fff;
}
button:disabled { opacity: .65; cursor: wait; }
@media (max-width: 1000px) { .modal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 900px) { .create-content { padding: 90px 16px 40px; } }
@media (max-width: 640px) {
  .create-card { padding: 20px; }
  .modal-grid { grid-template-columns: 1fr; }
  .modal-actions { flex-wrap: wrap; }
}
</style>
