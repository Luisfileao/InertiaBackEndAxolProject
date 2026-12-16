<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Inertia\Inertia;

class PaginaController extends Controller
{
    public function __invoke(Request $request, InterfaceController $dados)
    {
        $paginas = require base_path('routes/paginas.php');
        $nome = $request->route()->getName();
        $parametros = $request->route()->parameters();

        $props = [
            'navegacao' => [
                'nome' => $nome,
                'rotas' => array_map(fn ($pagina) => $pagina[0], $paginas),
                'parametros' => $parametros,
            ],
        ];
        if ($nome === 'contratos-view') {
            $props['empresaId'] = (int) $parametros['empresaId'];
        }
        if ($nome === 'dashboard') {
            $props['painel'] = fn () => $dados->consultar($request, $request->user()->id_empresa, 'dashboard/kpis');
        }
        if ($nome === 'transformer-report') {
            $props['ficha'] = fn () => $dados->consultar($request, $request->user()->id_empresa, 'relatorio/'.$parametros['id']);
        }
        return Inertia::render($paginas[$nome][1], $props);
    }
}
