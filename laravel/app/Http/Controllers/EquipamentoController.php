<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Illuminate\Support\Facades\URL;

class EquipamentoController extends Controller
{
    private function equipamentos(Request $request)
    {
        $user = $request->user();

        return DB::table('equipamento as e')
            ->join('transformador as t', 't.id_equipamento', 'e.id_equipamento')
            ->join('subestacao as s', 's.id_subestacao', 'e.id_subestacao')
            ->where('e.id_empresa', $user->id_empresa)->where('s.id_empresa', $user->id_empresa)
            ->select('e.id_equipamento', 'e.tag', 'e.numero_serie', 's.nome as subestacao', 't.potencia_mva', 't.tensao_maior_kv');
    }

    private function consulta(Request $request)
    {
        $filters = $request->validate([
            'id_subestacao' => 'nullable|integer|min:1|max:2147483647',
            'serial' => 'nullable|string|max:100',
            'order_by' => 'nullable|in:numero_serie,tag,potencia_mva,tensao_maior_kv',
            'direction' => 'nullable|in:asc,desc',
        ]);
        $query = $this->equipamentos($request);
        if ($request->filled('id_subestacao')) {
            $query->where('e.id_subestacao', $filters['id_subestacao']);
        }
        if ($request->filled('serial')) {
            $query->whereLike('e.numero_serie', '%'.$filters['serial'].'%');
        }

        return $query->orderBy($filters['order_by'] ?? 'numero_serie', $filters['direction'] ?? 'asc')
            ->orderBy('e.id_equipamento');
    }

    public function index(Request $request)
    {
        return Inertia::render('Lista', [
            'lista' => $this->consulta($request)->paginate(25)->withQueryString(),
            'filtros' => $request->only('id_subestacao', 'serial', 'order_by', 'direction'),
        ]);
    }

    public function exportar(Request $request)
    {
        $query = $this->consulta($request);
        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['ID', 'Tag', 'Série', 'Subestação', 'MVA', 'kV'], ';', '"', '');
            foreach ($query->cursor() as $row) {
                $values = array_map(fn ($v) => preg_match('/^\s*[=+@-]/u', (string) $v) ? "'".$v : $v, (array) $row);
                fputcsv($out, $values, ';', '"', '');
            }
            fclose($out);
        }, 'transformadores.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function componentes(int $id)
    {
        return DB::table('componente')->where('id_equipamento', $id)->where('ativo', true);
    }

    public function show(Request $request, int $id)
    {
        $item = $this->equipamentos($request)->where('e.id_equipamento', $id)->firstOrFail();
        $historico = DB::table('ensaio as a')
            ->join('componente as c', 'c.id_componente', 'a.id_componente')
            ->join('tipo_ensaio as t', 't.id_tipo_ensaio', 'a.id_tipo_ensaio')
            ->where('c.id_equipamento', $id)
            ->select('a.id_ensaio', 'a.data_ensaio', 'c.id_componente', 't.nome_tipo_ensaio')
            ->orderByDesc('a.data_ensaio')->orderByDesc('a.id_ensaio')->paginate(25);
        $medidas = DB::table('ensaio_variavel as m')
            ->join('variavel as v', 'v.id_variavel', 'm.id_variavel')
            ->whereIn('m.id_ensaio', $historico->pluck('id_ensaio'))
            ->orderBy('v.nome_variavel')
            ->get(['m.id_ensaio', 'm.valor', 'v.nome_variavel', 'v.unidade'])
            ->groupBy('id_ensaio');
        foreach ($historico as $ensaio) {
            $ensaio->relatorio = URL::temporarySignedRoute('ensaio.relatorio', now()->addHours(24),
                ['ensaio' => $ensaio->id_ensaio], absolute: false);
            $ensaio->medidas = $medidas->get($ensaio->id_ensaio, []);
        }

        return Inertia::render('Detalhes', [
            'item' => $item,
            'componentes' => $this->componentes($id)->get(['id_componente', 'numero_serie', 'tipo']),
            'tipos' => DB::table('tipo_ensaio')->orderBy('nome_tipo_ensaio')->get(['id_tipo_ensaio', 'nome_tipo_ensaio']),
            'variaveis' => DB::table('variavel')->orderBy('nome_variavel')->get(['id_variavel', 'nome_variavel', 'unidade']),
            'podeEditar' => $request->user()->can('registrar-ensaio'),
            'historico' => $historico,
            'hoje' => today()->toDateString(),
            'reservas' => DB::table('contingencia as r')
                ->join('equipamento as e', 'e.id_equipamento', 'r.id_equipamento_reserva')
                ->where('r.id_equipamento_principal', $id)
                ->where('e.id_empresa', $request->user()->id_empresa)
                ->orderBy('r.prioridade')
                ->get(['e.id_equipamento', 'e.numero_serie', 'e.tag', 'r.prioridade']),
            'simulacao' => DB::table('simulacao_geral')
                ->where('id_equipamento', $id)
                ->orderByDesc('data_simulacao')->orderByDesc('id_simulacao_geral')
                ->first(['data_simulacao', 'versao_software', 'muito_baixo', 'baixo', 'medio', 'alto', 'muito_alto']),
        ]);
    }

    public function registrar(Request $request, int $id)
    {
        abort_unless($request->user()->can('registrar-ensaio'), 403);
        $dados = $request->validate([
            'id_componente' => 'required|integer|min:1',
            'id_tipo_ensaio' => 'required|integer|exists:tipo_ensaio,id_tipo_ensaio',
            'data_ensaio' => 'required|date_format:Y-m-d|before_or_equal:today',
            'medidas' => 'required|array|min:1|max:200',
            'medidas.*.id_variavel' => 'required|integer|distinct|exists:variavel,id_variavel',
            'medidas.*.valor' => ['required', 'string', 'regex:/^-?[0-9]{1,12}(?:,[0-9]{1,6})?$/D'],
        ]);
        $ensaio = DB::transaction(function () use ($request, $id, $dados) {
            $this->equipamentos($request)->where('e.id_equipamento', $id)->lockForUpdate()->firstOrFail();
            $this->componentes($id)->where('id_componente', $dados['id_componente'])->lockForUpdate()->firstOrFail();
            $medidas = $dados['medidas'];
            unset($dados['medidas']);
            $key = DB::table('ensaio')->insertGetId($dados, 'id_ensaio');
            foreach ($medidas as $medida) {
                DB::table('ensaio_variavel')->insert([
                    'id_ensaio' => $key, 'id_variavel' => $medida['id_variavel'],
                    'valor' => str_replace(',', '.', $medida['valor']),
                ]);
            }
            return $key;
        });
        Log::info('Ensaio registrado', ['ensaio' => $ensaio, 'usuario' => $request->user()->getKey(), 'equipamento' => $id]);
        return redirect('/transformadores/'.$id);
    }
}
