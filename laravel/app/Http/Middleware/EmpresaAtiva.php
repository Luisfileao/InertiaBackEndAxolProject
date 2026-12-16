<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class EmpresaAtiva
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        abort_unless($user->ativo && in_array($user->perfil, ['usuario', 'engenheiro', 'admin'], true) && DB::table('empresa')
            ->where('id_empresa', $user->id_empresa)->where('ativo', true)->exists(), 403);

        \Inertia\Inertia::share('sessao', [
            'id' => $user->getKey(), 'nome' => $user->nome, 'perfil' => $user->perfil,
            'admin' => $user->can('administrar'), 'editar' => $user->can('registrar-ensaio'),
        ]);
        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Referrer-Policy', 'same-origin');

        return $response;
    }
}
