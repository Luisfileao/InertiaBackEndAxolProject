<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class RelatorioController extends Controller
{
    public function __invoke(Request $request, int $ensaio)
    {
        $empresa = $request->user()->id_empresa;
        $registro = DB::table('ensaio as a')
            ->join('tipo_ensaio as t', 't.id_tipo_ensaio', 'a.id_tipo_ensaio')
            ->join('componente as c', 'c.id_componente', 'a.id_componente')
            ->join('equipamento as e', 'e.id_equipamento', 'c.id_equipamento')
            ->join('subestacao as s', 's.id_subestacao', 'e.id_subestacao')
            ->where('a.id_ensaio', $ensaio)
            ->where('s.id_empresa', $empresa)->where('e.id_empresa', $empresa)
            ->select('a.id_ensaio', 'a.data_ensaio', 't.nome_tipo_ensaio',
                'c.id_componente', 'c.tipo', 'c.numero_serie as serie_componente',
                'e.id_equipamento', 'e.numero_serie', 'e.tag', 's.nome as subestacao')
            ->firstOrFail();

        $medidas = DB::table('ensaio_variavel as m')
            ->join('variavel as v', 'v.id_variavel', 'm.id_variavel')
            ->where('m.id_ensaio', $registro->id_ensaio)
            ->orderBy('v.nome_variavel')
            ->get(['v.nome_variavel', 'm.valor', 'v.unidade']);

        Log::info('Relatório de ensaio consultado', [
            'empresa' => $empresa, 'usuario' => $request->user()->getKey(), 'ensaio' => $ensaio,
        ]);

        return Inertia::render('RelatorioEnsaio', [
            'registro' => $registro, 'medidas' => $medidas,
            'expira' => date('d/m/Y H:i', (int) $request->query('expires')),
        ]);
    }
}
