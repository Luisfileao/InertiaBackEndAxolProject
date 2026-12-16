<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        \Illuminate\Support\Facades\Gate::define('administrar', fn (\App\Models\User $user) =>
            $user->ativo && $user->perfil === 'admin');
        \Illuminate\Support\Facades\Gate::define('registrar-ensaio', fn (\App\Models\User $user) =>
            $user->ativo && in_array($user->perfil, ['admin', 'engenheiro'], true));
    }
}
