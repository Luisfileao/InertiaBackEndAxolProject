<?php

use App\Http\Controllers\PainelController;
use App\Http\Controllers\EnsaioController;
use App\Http\Controllers\CadastroController;
use App\Http\Controllers\UsuarioController;
use App\Http\Controllers\EquipamentoController;
use App\Http\Controllers\SessaoController;
use App\Http\Controllers\SubestacaoController;
use App\Http\Controllers\RelatorioController;
use App\Http\Middleware\EmpresaAtiva;
use Illuminate\Support\Facades\Route;


foreach (require __DIR__.'/paginas.php' as $nome => [$uri, $componente]) {
    $publica = in_array($nome, ['login', 'forgot-password', 'reset-password'], true);
    Route::get($uri, \App\Http\Controllers\PaginaController::class)
        ->middleware($publica ? ['guest'] : ['auth', EmpresaAtiva::class])
        ->whereNumber(['id', 'empresaId'])->name($nome);
}

Route::middleware('guest')->group(function () {
    Route::post('/login', [SessaoController::class, 'entrar'])->middleware('throttle:5,1');
});
Route::post('/logout', [SessaoController::class, 'sair'])->middleware('auth');
Route::middleware(['auth', EmpresaAtiva::class])->group(function () {
    Route::get('/gestao', PainelController::class);
    Route::get('/gestao/analises', [EnsaioController::class, 'index']);
    Route::redirect('/componentes', '/cadastros/componentes');
    Route::get('/cadastros/{modulo}', [CadastroController::class, 'index']);
    Route::post('/cadastros/{modulo}', [CadastroController::class, 'salvar']);
    Route::patch('/cadastros/{modulo}/{id}', [CadastroController::class, 'salvar'])->whereNumber('id');
    Route::middleware('can:administrar')->group(function () {
        Route::get('/gestao/usuarios', [UsuarioController::class, 'index']);
        Route::post('/usuarios', [UsuarioController::class, 'salvar']);
        Route::patch('/usuarios/{id}', [UsuarioController::class, 'salvar'])->whereNumber('id');
    });
    Route::get('/relatorios/ensaios/{ensaio}', RelatorioController::class)
        ->whereNumber('ensaio')->middleware('signed:relative')->name('ensaio.relatorio');
    Route::get('/gestao/subestacoes', SubestacaoController::class);
    Route::get('/gestao/transformadores', [EquipamentoController::class, 'index']);
    Route::get('/subestacoes/exportar', [\App\Http\Controllers\InterfaceController::class, 'exportarSubestacoes']);
    Route::get('/transformadores/exportar', [EquipamentoController::class, 'exportar']);
    Route::get('/transformadores/{id}', [EquipamentoController::class, 'show'])->whereNumber('id');
    Route::post('/transformadores/{id}/ensaios', [EquipamentoController::class, 'registrar'])->whereNumber('id');

    Route::post('/formularios/{modulo}', [CadastroController::class, 'gravar'])->whereIn('modulo', ['subestacoes', 'transformadores']);
    Route::patch('/formularios/{modulo}/{id}', [CadastroController::class, 'gravar'])->whereIn('modulo', ['subestacoes', 'transformadores'])->whereNumber('id');
    Route::post('/api/{modulo}', [CadastroController::class, 'gravar'])->whereIn('modulo', ['subestacoes', 'transformadores']);
    Route::patch('/api/{modulo}/{id}', [CadastroController::class, 'gravar'])->whereIn('modulo', ['subestacoes', 'transformadores'])->whereNumber('id');
    Route::get('/api/{caminho}', \App\Http\Controllers\InterfaceController::class)->where('caminho', '.*');
});
