<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class PainelController extends Controller
{
    public function __invoke(Request $request)
    {
        $empresa = $request->user()->id_empresa;
        $dados = $request->validate(['busca' => 'nullable|string|max:100']);
        $consulta = DB::table('equipamento as e')
            ->join('transformador as t', 't.id_equipamento', 'e.id_equipamento')
            ->join('subestacao as s', 's.id_subestacao', 'e.id_subestacao')
            ->where('e.id_empresa', $empresa)->where('s.id_empresa', $empresa);
        if ($request->filled('busca')) {
            $termo = '%'.$dados['busca'].'%';
            $consulta->where(fn ($q) => $q->whereLike('e.numero_serie', $termo)
                ->orWhereLike('e.tag', $termo)->orWhereLike('s.nome', $termo));
        }
        $resumo = (clone $consulta)->selectRaw('count(*) as total, count(distinct s.id_subestacao) as subestacoes,
            count(*) filter (where e.ativo) as ativos, sum(t.potencia_mva) as potencia, sum(t.volume) as volume')->first();
        $pontos = (clone $consulta)
            ->where(fn ($q) => $q->where(fn ($p) => $p->whereNotNull('e.latitude')->whereNotNull('e.longitude'))
                ->orWhere(fn ($p) => $p->whereNotNull('s.latitude')->whereNotNull('s.longitude')))
            ->selectRaw('e.id_equipamento, e.numero_serie, e.tag, s.nome as subestacao,
                case when e.latitude is not null and e.longitude is not null then e.latitude else s.latitude end as latitude,
                case when e.latitude is not null and e.longitude is not null then e.longitude else s.longitude end as longitude')
            ->orderBy('e.id_equipamento')->limit(1001)->get();

        return Inertia::render('PainelGeral', [
            'resumo' => $resumo,
            'pontos' => $pontos->take(1000),
            'limitado' => $pontos->count() > 1000,
            'busca' => $dados['busca'] ?? '',
            'lista' => $consulta->select('e.id_equipamento', 'e.numero_serie', 'e.tag', 's.nome as subestacao')
                ->orderBy('e.numero_serie')->orderBy('e.id_equipamento')->paginate(12)->withQueryString(),
        ]);
    }
}
