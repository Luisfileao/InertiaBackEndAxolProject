<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class CadastroController extends Controller
{
    private const ADMIN = ['empresas', 'contratos'];

    private function lista(string $modulo, int $empresa)
    {
        return match ($modulo) {
            'empresas' => DB::table('empresa')->where('id_empresa', $empresa),
            'contratos' => DB::table('contrato')->where('id_empresa', $empresa),
            'subestacoes' => DB::table('subestacao')->where('id_empresa', $empresa),
            'transformadores' => DB::table('equipamento as e')->join('transformador as t', 'e.id_equipamento', 't.id_equipamento')
                ->where('e.id_empresa', $empresa),
            'componentes', 'comutador' => DB::table('componente as c')
                ->join('equipamento as e', 'e.id_equipamento', 'c.id_equipamento')
                ->leftJoin('comutador as o', 'c.id_componente', 'o.id_componente')
                ->where('e.id_empresa', $empresa)
                ->when($modulo === 'comutador', fn ($q) => $q->where('c.tipo', 'comutador'))
                ->select('c.*', 'o.modelo', 'o.filtro', 'e.numero_serie as equipamento'),
            'tr-reserva' => DB::table('contingencia as r')
                ->join('equipamento as p', 'p.id_equipamento', 'r.id_equipamento_principal')
                ->join('equipamento as b', 'b.id_equipamento', 'r.id_equipamento_reserva')
                ->where('p.id_empresa', $empresa)->where('b.id_empresa', $empresa)
                ->select('r.*', 'p.numero_serie as principal', 'b.numero_serie as reserva'),
            default => abort(404),
        };
    }

    public function index(Request $request, string $modulo)
    {
        $admin = in_array($modulo, self::ADMIN, true);
        abort_if($admin && !$request->user()->can('administrar'), 403);
        $empresa = $request->user()->id_empresa;
        $consulta = $this->lista($modulo, $empresa);
        $pk = match ($modulo) {
            'empresas' => 'id_empresa', 'contratos' => 'id_contrato', 'subestacoes' => 'id_subestacao',
            'transformadores' => 'id_equipamento', 'tr-reserva' => 'id_contingencia', default => 'id_componente',
        };
        $ordem = match ($pk) {
            'id_componente' => 'c.id_componente', 'id_equipamento' => 'e.id_equipamento', default => $pk,
        };

        return Inertia::render('CadastroTecnico', [
            'modulo' => $modulo, 'pk' => $pk,
            'lista' => $consulta->orderByDesc($ordem)->paginate(25),
            'equipamentos' => in_array($modulo, ['tr-reserva', 'componentes', 'comutador'])
                ? DB::table('equipamento')->where('id_empresa', $empresa)->orderBy('numero_serie')
                    ->get(['id_equipamento', 'numero_serie', 'tag']) : [],
            'subestacoes' => $modulo === 'transformadores'
                ? DB::table('subestacao')->where('id_empresa', $empresa)->orderBy('nome')->get(['id_subestacao', 'nome']) : [],
        ]);
    }


    public function gravar(Request $request, string $modulo, ?int $id = null)
    {
        abort_unless($request->user()->can('registrar-ensaio'), 403);
        $empresa = $request->user()->id_empresa;
        if ($modulo === 'transformadores') {
            $request->validate([
                'serial' => 'required|string|max:100', 'equipamento' => 'required|string|max:45',
                'subestacao_nome' => 'required|string|max:255',
                'potencia' => ['nullable', 'regex:/^\d{1,9}(?:[.,]\d{1,2})?$/D'],
            ]);
            $ids = DB::table('subestacao')->where('id_empresa', $empresa)
                ->where('nome', $request->input('subestacao_nome'))->limit(2)->pluck('id_subestacao');
            if ($ids->count() !== 1) {
                throw ValidationException::withMessages(['subestacao_nome' => 'Selecione uma subestação cadastrada com nome único.']);
            }
            foreach (['tempo_reposicao','custo_falha','severidade','reserva_institucional','reserva_local'] as $campo) {
                if ($request->filled($campo)) {
                    throw ValidationException::withMessages([$campo => 'O banco atual não possui o campo '.$campo.'. Deixe-o vazio para salvar.']);
                }
            }
            $atual = $id ? DB::table('equipamento')->where('id_empresa', $empresa)
                ->where('id_equipamento', $id)->firstOrFail() : null;
            if ($request->filled('comutador')) {
                $temComutador = $id && DB::table('componente')->where('id_equipamento', $id)
                    ->where('tipo', 'comutador')->where('ativo', true)->exists();
                if (($request->input('comutador') === 'SIM') !== $temComutador) {
                    throw ValidationException::withMessages(['comutador' => 'O vínculo é feito no cadastro de comutadores. Deixe o campo vazio.']);
                }
            }
            $dados = $request->only(['tag','unidade','fabricante','ano_fabricacao','latitude','longitude','oleo_fluido','volume','refrigeracao','carregamento']);
            $dados['id_subestacao'] = $ids->first();
            $dados['numero_serie'] = $request->input('serial');
            $dados['sigla_equipamento'] = $request->input('equipamento');
            $dados['ativo'] = $atual->ativo ?? true;
            foreach (['operando','selado'] as $campo) {
                if ($request->has($campo)) {
                    $dados[$campo] = match ($request->input($campo)) {
                        'SIM' => true, 'NAO', 'NÃO' => false, default => null,
                    };
                }
            }
            foreach (['primaria','secundaria'] as $lado) {
                $entrada = $request->input('t_'.$lado);
                $dados['tensao_'.$lado.'_kv'] = $entrada === null ? null :
                    str_replace(',', '.', preg_replace('/\s*kv$/i', '', trim((string) $entrada)));
            }
            $dados['tensao_maior_kv'] = max((float) $dados['tensao_primaria_kv'], (float) $dados['tensao_secundaria_kv']) ?: null;
            $dados['potencia_mva'] = $request->filled('potencia')
                ? (float) str_replace(',', '.', $request->input('potencia')) / 1000 : null;
            $request->replace($dados);
        }
        return $this->salvar($request, $modulo, $id);
    }

    public function salvar(Request $request, string $modulo, ?int $id = null)
    {
        $empresa = $request->user()->id_empresa;
        $admin = in_array($modulo, self::ADMIN, true);
        abort_unless($request->user()->can($admin ? 'administrar' : 'registrar-ensaio'), 403);
        $local = ['latitude' => 'nullable|numeric|between:-90,90', 'longitude' => 'nullable|numeric|between:-180,180'];
        $base = [
            'numero_serie' => 'nullable|string|max:100', 'fabricante' => 'nullable|string|max:100',
            'ano_fabricacao' => 'nullable|integer|min:1900|max:2100', 'ativo' => 'required|boolean',
        ];
        $equipamento = ['required', 'integer', Rule::exists('equipamento', 'id_equipamento')->where('id_empresa', $empresa)];
        $rules = match ($modulo) {
            'empresas' => ['nome' => 'required|string|max:255', 'descricao' => 'nullable|string|max:2048', 'codigo' => 'nullable|string|max:255'],
            'contratos' => ['data_inicio' => 'required|date_format:Y-m-d', 'data_fim' => 'required|date_format:Y-m-d|after_or_equal:data_inicio',
                'limite_equipamentos' => 'required|integer|min:1|max:2147483647'],
            'subestacoes' => ['nome' => 'required|string|max:255', 'referencia' => 'nullable|string|max:255'] + $local,
            'transformadores' => [
                'id_subestacao' => ['required', 'integer', Rule::exists('subestacao', 'id_subestacao')->where('id_empresa', $empresa)],
                'sigla_equipamento' => 'required|string|max:45', 'tag' => 'nullable|string|max:50',
                'unidade' => 'nullable|string|max:30', 'potencia_mva' => 'nullable|decimal:0,2|gt:0|max:999999.99|numeric',
                'tensao_primaria_kv' => 'nullable|numeric|decimal:0,2|gt:0|max:999999.99',
                'tensao_secundaria_kv' => 'nullable|numeric|decimal:0,2|gt:0|max:999999.99',
                'tensao_maior_kv' => 'nullable|numeric|decimal:0,2|gt:0|max:999999.99',
                'volume' => 'nullable|numeric|decimal:0,2|between:0,99999999.99',
                'oleo_fluido' => 'nullable|string|max:45', 'refrigeracao' => 'nullable|string|max:20',
                'carregamento' => 'nullable|numeric|decimal:0,2|between:0,9999.99',
                'selado' => 'nullable|boolean', 'operando' => 'nullable|boolean',
            ] + $base + $local,
            'componentes', 'comutador' => [
                'id_equipamento' => $equipamento, 'tipo' => $modulo === 'comutador' ? 'required|in:comutador' : 'required|in:parte_ativa,bucha,comutador,rota',
                'modelo' => 'nullable|string|max:100', 'filtro' => 'nullable|string|max:45',
            ] + $base,
            'tr-reserva' => ['id_equipamento_principal' => $equipamento, 'id_equipamento_reserva' => [...$equipamento, 'different:id_equipamento_principal'],
                'prioridade' => 'nullable|integer|min:1|max:32767'],
            default => abort(404),
        };
        $dados = $request->validate($rules);
        $tabela = match ($modulo) {
            'empresas' => 'empresa', 'contratos' => 'contrato', 'subestacoes' => 'subestacao',
            'transformadores' => 'equipamento', 'tr-reserva' => 'contingencia', default => 'componente',
        };
        $pk = 'id_'.$tabela;
        try {
            DB::transaction(function () use ($tabela, $pk, $id, $empresa, $dados, $modulo, $request, $base, $local) {
                abort_if($tabela === 'empresa' && $id !== $empresa, 403);
                $registro = $id ? DB::table($tabela)->where($pk, $id)->lockForUpdate()->firstOrFail() : null;
                if ($registro) {
                    $coluna = match ($tabela) {
                        'componente' => 'c.id_componente', 'equipamento' => 'e.id_equipamento', default => $pk,
                    };
                    abort_unless($this->lista($modulo, $empresa)->where($coluna, $id)->exists(), 404);
                }
                $subtipo = null;
                $extra = [];
                if ($tabela === 'equipamento') {
                    $campos = [...array_keys($base), ...array_keys($local), 'tag', 'unidade', 'id_subestacao', 'operando'];
                    $subtipo = 'transformador';
                    $extra = Arr::except($dados, $campos);
                    $dados = Arr::only($dados, $campos) + ['tipo' => $subtipo];
                } elseif ($tabela === 'componente') {
                    if ($registro && ($registro->tipo !== $dados['tipo'] || $registro->id_equipamento !== (int) $dados['id_equipamento'])) {
                        throw ValidationException::withMessages(['tipo' => 'O tipo e o equipamento de um componente não podem ser trocados.']);
                    }
                    $subtipo = $dados['tipo'];
                    if ($subtipo === 'comutador') {
                        $extra = Arr::only($dados, ['modelo', 'filtro']);
                    }
                    $dados = Arr::except($dados, ['modelo', 'filtro']);
                }
                if (in_array($tabela, ['contrato', 'subestacao', 'equipamento'], true)) {
                    $dados['id_empresa'] = $empresa;
                }
                if ($id) {
                    $dados['alterado_em'] = now();
                    unset($dados['tipo']);
                    DB::table($tabela)->where($pk, $id)->update($dados);
                    if ($extra) {
                        DB::table($subtipo)->where($pk, $id)->update($extra);
                    }
                } else {
                    $id = DB::table($tabela)->insertGetId($dados, $pk);
                    if ($subtipo) {
                        DB::table($subtipo)->insert([$pk => $id] + $extra);
                    }
                }
                \Illuminate\Support\Facades\Log::info('Cadastro alterado', [
                    'id_empresa' => $empresa, 'id_usuario' => $request->user()->getKey(),
                    'recurso' => $modulo, 'registro' => $id, 'acao' => $registro ? 'alterar' : 'criar',
                ]);
            });
        } catch (\Illuminate\Database\UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['cadastro' => 'Identificação já cadastrada. Confira os campos e tente novamente.']);
        }
        if ($request->expectsJson() && !$request->header('X-Inertia')) {
            return response()->json(['success' => true, 'data' => null, 'message' => 'Cadastro salvo.']);
        }
        return back();
    }
}
