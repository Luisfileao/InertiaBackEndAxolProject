<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

// Contrato de leitura usado pelos componentes Vue originais.
class InterfaceController extends Controller
{
    public function __invoke(Request $request, string $caminho)
    {
        $empresa = $request->user()->id_empresa;
        $dados = $this->consultar($request, $empresa, $caminho);
        return response()->json(['success' => true, 'data' => $dados, 'message' => '']);
    }

    private function equipamentos(int $empresa)
    {
        return DB::table('equipamento as e')
            ->join('transformador as t', 't.id_equipamento', 'e.id_equipamento')
            ->join('subestacao as s', 's.id_subestacao', 'e.id_subestacao')
            ->where('e.id_empresa', $empresa)->where('s.id_empresa', $empresa)
            ->selectRaw("e.id_equipamento as id, e.id_empresa as empresa_id, e.numero_serie as serial,
                e.tag, e.unidade, e.fabricante, e.ano_fabricacao, s.id_subestacao as subestacao_id,
                s.nome as subestacao, s.referencia, t.sigla_equipamento as equipamento, t.oleo_fluido,
                t.tensao_primaria_kv as t_primaria, t.tensao_secundaria_kv as t_secundaria,
                t.tensao_maior_kv as t_maior, t.potencia_mva * 1000 as potencia, t.volume, t.refrigeracao,
                t.carregamento, case when e.operando then 'SIM' when not e.operando then 'NAO' end as operando,
                case when t.selado then 'SIM' when not t.selado then 'NAO' end as selado,
                case when e.latitude is not null and e.longitude is not null then e.latitude else s.latitude end as latitude,
                case when e.latitude is not null and e.longitude is not null then e.longitude else s.longitude end as longitude,
                case when exists (select 1 from componente c where c.id_equipamento = e.id_equipamento
                    and c.tipo = 'comutador' and c.ativo) then 'SIM' else 'NAO' end as comutador,
                'Pendente' as status");
    }

    private function filtrar(Request $request, $query, array $campos)
    {
        $parametros = $request->validate([
            'per_page' => 'sometimes|integer|min:1', 'page' => 'sometimes|integer|min:1',
            'search' => 'nullable|string|max:255', 'serial' => 'nullable|string|max:255',
            'nome' => 'nullable|string|max:255',
        ]);
        $lista = DB::query()->fromSub($query, 'origem');
        foreach (['nome', 'serial', 'search'] as $campo) {
            if (isset($parametros[$campo]) && $parametros[$campo] !== '') {
                $coluna = in_array($campo, $campos, true) ? $campo : $campos[0];
                $lista->whereLike($coluna, '%'.$parametros[$campo].'%');
            }
        }
        $ordem = $request->query('order_by');
        if (in_array($ordem, $campos, true)) {
            $lista->orderBy($ordem, $request->query('direction') === 'desc' ? 'desc' : 'asc');
        }

        return $lista->orderBy('id');
    }

    private function pagina(Request $request, $query, array $campos)
    {
        return $this->filtrar($request, $query, $campos)->paginate(min(1000, $request->integer('per_page', 25)));
    }

    private function subestacoes(int $empresa)
    {
        return DB::table('subestacao')->where('id_empresa', $empresa)
            ->select('id_subestacao as id', 'id_empresa as empresa_id', 'nome', 'referencia', 'latitude', 'longitude');
    }

    public function exportarSubestacoes(Request $request)
    {
        $query = $this->filtrar($request, $this->subestacoes($request->user()->id_empresa), ['nome', 'referencia']);
        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['ID', 'Nome', 'Referência', 'Latitude', 'Longitude'], ';', '"', '');
            $texto = static fn ($v) => preg_match('/^\s*[=+@-]/u', (string) $v) ? "'".$v : $v;
            foreach ($query->cursor() as $row) {
                fputcsv($out, [$row->id, $texto($row->nome), $texto($row->referencia), $row->latitude, $row->longitude], ';', '"', '');
            }
            fclose($out);
        }, 'subestacoes.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function consultar(Request $request, int $empresa, string $rota)
    {
        $equipamentos = $this->equipamentos($empresa);
        $subestacoes = $this->subestacoes($empresa);
        if ($rota === 'dashboard/kpis') {
            $pontos = $equipamentos->get()->keyBy('id');
            $reservas = DB::table('contingencia as r')
                ->join('equipamento as e', 'e.id_equipamento', 'r.id_equipamento_principal')
                ->where('e.id_empresa', $empresa)->orderBy('prioridade')
                ->get(['id_equipamento_principal', 'id_equipamento_reserva'])->groupBy('id_equipamento_principal');
            $resumo = $pontos->map(fn ($p) => (array) $p);
            foreach ($pontos as $ponto) {
                $ponto->contingencias = collect($reservas->get($ponto->id, []))
                    ->map(fn ($r) => $resumo->get($r->id_equipamento_reserva))->filter()->values();
            }
            return ['map_points' => $pontos->values()];
        }
        if ($rota === 'transformadores') {
            return $this->pagina($request, $equipamentos, ['serial', 'tag', 'subestacao', 'potencia', 'ano_fabricacao', 'fabricante']);
        }
        if ($rota === 'transformadores/agrupamentos') {
            $grupos = $equipamentos->get()->groupBy('subestacao_id');
            return ['subestacoes' => $subestacoes->get()->map(fn ($s) => [
                'id' => $s->id, 'NOME' => $s->nome, 'REFERENCIA' => $s->referencia,
                'LATITUDE' => $s->latitude, 'LONGITUDE' => $s->longitude, 'transformadores' => $grupos->get($s->id, []),
            ])];
        }
        if (preg_match('~^(transformadores|relatorio)/([1-9][0-9]*)$~', $rota, $m)) {
            $item = $equipamentos->where('e.id_equipamento', $m[2])->firstOrFail();
            if ($m[1] === 'transformadores') return $item;
            $item->tensao = $item->t_maior;
            return [
                'tr-oleo' => ['transformador' => $item, 'analises_transformador' => (object) [], 'proximas_coletas' => []],
                'tr-oltc' => ['comutador' => null, 'analises_comutador' => (object) []],
                'tr-rota' => ['transformador' => $item, 'analises_rota' => (object) []],
                'tr-confiabilidade' => ['calculado' => false],
            ];
        }
        if ($rota === 'subestacoes') {
            return $this->pagina($request, $subestacoes, ['nome', 'referencia']);
        }
        if ($rota === 'comutador') {
            $query = DB::table('componente as c')->join('comutador as o', 'o.id_componente', 'c.id_componente')
                ->join('equipamento as e', 'e.id_equipamento', 'c.id_equipamento')
                ->where('e.id_empresa', $empresa)->where('c.ativo', true)
                ->when($request->filled('transformador_id'), fn ($q) => $q->where('e.id_equipamento', $request->integer('transformador_id')))
                ->selectRaw("c.id_componente as id, c.id_equipamento as transformador_id, c.numero_serie as serial_oltc,
                    c.ano_fabricacao as ano_de_fabricacao, c.fabricante, o.modelo, o.filtro,
                    json_build_object('serial', e.numero_serie, 'tag', e.tag, 'unidade', e.unidade) as transformador");
            return $this->pagina($request, $query, ['serial_oltc','modelo','fabricante'])->through(function ($row) {
                $row->transformador = json_decode($row->transformador);
                return $row;
            });
        }
        if ($rota === 'contingencias') {
            $query = DB::table('contingencia as r')
                ->join('equipamento as e', 'e.id_equipamento', 'r.id_equipamento_principal')
                ->join('equipamento as b', 'b.id_equipamento', 'r.id_equipamento_reserva')
                ->where('e.id_empresa', $empresa)->where('b.id_empresa', $empresa)
                ->select('r.id_contingencia as id', 'r.prioridade', 'r.id_equipamento_principal as transformador_principal_id',
                    'r.id_equipamento_reserva as transformador_reserva_id');
            $pagina = $this->pagina($request, $query, ['prioridade']);
            $ids = $pagina->pluck('transformador_principal_id')->merge($pagina->pluck('transformador_reserva_id'));
            $mapa = $equipamentos->whereIn('e.id_equipamento', $ids)->get()->keyBy('id');
            return $pagina->through(function ($r) use ($mapa) {
                $r->principal = $mapa->get($r->transformador_principal_id);
                $r->reserva = $mapa->get($r->transformador_reserva_id);
                return $r;
            });
        }
        if ($rota === 'tipos-ensaios') {
            return DB::table('tipo_ensaio')->get(['id_tipo_ensaio as id', 'nome_tipo_ensaio as nome']);
        }
        if (in_array($rota, ['empresas','users','contratos','contratos/empresa/'.$empresa], true)) {
            abort_unless($request->user()->can('administrar'), 403);
            if ($rota === 'empresas') return DB::table('empresa')->where('id_empresa', $empresa)->get(['id_empresa as id','nome','codigo','descricao','logo_path']);
            if ($rota === 'users') return DB::table('usuario')->where('id_empresa', $empresa)
                ->get(['id_usuario as id', 'nome', 'email_enc', 'perfil', 'id_empresa as empresa_id', 'criado_em as created_at'])
                ->map(function ($u) {
                    try {
                        $email = decrypt($u->email_enc);
                    } catch (\Illuminate\Contracts\Encryption\DecryptException) {
                        $email = 'E-mail indisponível';
                    }
                    unset($u->email_enc);
                    return (array) $u + ['email' => $email, 'grupo_ids' => [], 'grupos' => []];
                });
            return DB::table('contrato')->where('id_empresa', $empresa)->get(['id_contrato as id','id_empresa as empresa_id','data_inicio','data_fim','limite_equipamentos']);
        }
        if ($rota === 'tr-rota/inspecoes/formulario') {
            return ['fields' => [], 'field_count' => 0, 'accepted_payload_modes' => []];
        }
        if (preg_match('~^logs-sistema/[0-9]+$~', $rota)) return null;
        if (in_array($rota, ['modos-falhas','grupos','permissoes','tr-rota/inspecoes','app-pdf/schemas','app-pdf/document-types'], true)) return [];
        if (in_array($rota, ['app-pdf/lotes','coletas','coleta-comutador','logs-sistema','tratamentos','tr-rota','confiabilidade',
            'cromatografias','cromatografia-comutador','fisico-quimicos','fisico-quimico-comutador','ensaios-especiais'], true)) {
            return new LengthAwarePaginator([], 0, 25);
        }
        abort(404);
    }
}
