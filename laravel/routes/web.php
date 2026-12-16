<?php

use App\Http\Middleware\EmpresaAtiva;
use Illuminate\Support\Facades\Route;

foreach (require __DIR__.'/paginas.php' as $nome => [$uri, $componente]) {
    $publica = in_array($nome, ['login', 'forgot-password', 'reset-password'], true);
    Route::get($uri, function () {})
        ->middleware($publica ? ['guest'] : ['auth', EmpresaAtiva::class])
        ->whereNumber(['id', 'empresaId'])->name($nome);
}

Route::middleware('guest')->group(function () {
    Route::post('/login', function () {})->middleware('throttle:5,1');
});
Route::post('/logout', function () {})->middleware('auth');
Route::middleware(['auth', EmpresaAtiva::class])->group(function () {
    Route::get('/gestao', function () {});
    Route::get('/gestao/analises', function () {});
    Route::redirect('/componentes', '/cadastros/componentes');
    Route::get('/cadastros/{modulo}', function () {});
    Route::post('/cadastros/{modulo}', function () {});
    Route::patch('/cadastros/{modulo}/{id}', function () {})->whereNumber('id');
    Route::middleware('can:administrar')->group(function () {
        Route::get('/gestao/usuarios', function () {});
        Route::post('/usuarios', function () {});
        Route::patch('/usuarios/{id}', function () {})->whereNumber('id');
    });
    Route::get('/relatorios/ensaios/{ensaio}', function () {})
        ->whereNumber('ensaio')->middleware('signed:relative')->name('ensaio.relatorio');
    Route::get('/gestao/subestacoes', function () {});
    Route::get('/gestao/transformadores', function () {});
    Route::get('/subestacoes/exportar', function () {});
    Route::get('/transformadores/exportar', function () {});
    Route::get('/transformadores/{id}', function () {})->whereNumber('id');
    Route::post('/transformadores/{id}/ensaios', function () {})->whereNumber('id');

    Route::post('/formularios/{modulo}', function () {})->whereIn('modulo', ['subestacoes', 'transformadores']);
    Route::patch('/formularios/{modulo}/{id}', function () {})->whereIn('modulo', ['subestacoes', 'transformadores'])->whereNumber('id');
    Route::post('/api/{modulo}', function () {})->whereIn('modulo', ['subestacoes', 'transformadores']);
    Route::patch('/api/{modulo}/{id}', function () {})->whereIn('modulo', ['subestacoes', 'transformadores'])->whereNumber('id');
    Route::get('/api/{caminho}', function () {})->where('caminho', '.*');
});
