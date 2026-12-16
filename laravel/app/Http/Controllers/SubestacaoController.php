<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class SubestacaoController extends Controller
{
    public function __invoke(Request $request)
    {
        $empresa = $request->user()->id_empresa;
        $filtros = $request->validate(['nome' => 'nullable|string|max:255']);
        $totais = DB::table('equipamento as e')
            ->join('transformador as t', 't.id_equipamento', 'e.id_equipamento')
            ->where('e.id_empresa', $empresa)
            ->groupBy('e.id_subestacao')
            ->selectRaw('e.id_subestacao, count(*) as quantidade, sum(t.potencia_mva) as potencia');

        $lista = DB::table('subestacao as s')
            ->where('s.id_empresa', $empresa)
            ->leftJoinSub($totais, 'resumo', 'resumo.id_subestacao', 's.id_subestacao')
            ->when($request->filled('nome'), fn ($query) => $query->whereLike('s.nome', '%'.$filtros['nome'].'%'))
            ->select('s.id_subestacao', 's.nome', 's.referencia', 'resumo.quantidade', 'resumo.potencia')
            ->orderBy('s.nome')->orderBy('s.id_subestacao')
            ->paginate(25)->withQueryString();

        return Inertia::render('ListaSubestacoes', ['lista' => $lista, 'nome' => $filtros['nome'] ?? '']);
    }
}
