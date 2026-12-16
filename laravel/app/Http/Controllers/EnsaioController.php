<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Inertia\Inertia;

class EnsaioController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate(['serial' => 'nullable|string|max:100']);
        $lista = DB::table('ensaio as a')
            ->join('tipo_ensaio as t', 't.id_tipo_ensaio', 'a.id_tipo_ensaio')
            ->join('componente as c', 'c.id_componente', 'a.id_componente')
            ->join('equipamento as e', 'e.id_equipamento', 'c.id_equipamento')
            ->where('e.id_empresa', $request->user()->id_empresa)
            ->when($request->filled('serial'), fn ($query) => $query->whereLike('e.numero_serie', '%'.$filters['serial'].'%'))
            ->select('a.id_ensaio', 'a.data_ensaio', 't.nome_tipo_ensaio', 'c.id_componente',
                'c.tipo', 'e.id_equipamento', 'e.numero_serie', 'e.tag')
            ->orderByDesc('a.data_ensaio')->orderByDesc('a.id_ensaio')->paginate(25)->withQueryString();
        foreach ($lista as $ensaio) {
            $ensaio->relatorio = URL::temporarySignedRoute('ensaio.relatorio', now()->addHours(24),
                ['ensaio' => $ensaio->id_ensaio], absolute: false);
        }

        return Inertia::render('ListaEnsaios', ['lista' => $lista, 'serial' => $filters['serial'] ?? '']);
    }
}
