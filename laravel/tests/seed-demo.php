<?php

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (!$app->environment('local') || !getenv('PGPORT') || !getenv('PGPASSWORD')
    || config('database.default') !== 'pgsql'
    || (string) config('database.connections.pgsql.port') !== getenv('PGPORT')
    || config('database.connections.pgsql.password') !== getenv('PGPASSWORD')
    || DB::table('empresa')->exists()) {
    throw new RuntimeException('Use um cluster temporário vazio.');
}

$password = Str::random(18);
$email = 'engenharia@example.org';
$adminPassword = Str::random(18);

DB::transaction(function () use ($email, $password, $adminPassword) {
    $empresa = DB::table('empresa')->insertGetId(['nome' => 'SIARO Demonstração'], 'id_empresa');
    User::forceCreate([
        'id_empresa' => $empresa, 'nome' => 'Demonstração', 'perfil' => 'engenheiro',
        'email_enc' => encrypt($email), 'email_hash' => User::emailHash($email),
        'senha_hash' => Hash::make($password),
    ]);
    User::forceCreate([
        'id_empresa' => $empresa, 'nome' => 'Administração', 'perfil' => 'admin',
        'email_enc' => encrypt('admin@example.org'), 'email_hash' => User::emailHash('admin@example.org'),
        'senha_hash' => Hash::make($adminPassword),
    ]);
    $se = DB::table('subestacao')->insertGetId(['id_empresa' => $empresa, 'nome' => 'SE Demo', 'latitude' => -21.13, 'longitude' => -44.25], 'id_subestacao');
    foreach (['TR-001', 'TR-002'] as $serie) {
        $id = DB::table('equipamento')->insertGetId([
            'id_empresa' => $empresa, 'id_subestacao' => $se, 'numero_serie' => $serie, 'tipo' => 'transformador',
        ], 'id_equipamento');
        DB::table('transformador')->insert(['id_equipamento' => $id, 'sigla_equipamento' => 'TR', 'potencia_mva' => 25, 'tensao_maior_kv' => 138]);
        foreach (['A', 'B'] as $codigo) {
            $component = DB::table('componente')->insertGetId([
                'id_equipamento' => $id, 'tipo' => 'comutador', 'numero_serie' => $serie.'-'.$codigo,
            ], 'id_componente');
            DB::table('comutador')->insert(['id_componente' => $component]);
        }
    }
    DB::table('contingencia')->insert(['id_equipamento_principal' => 1, 'id_equipamento_reserva' => 2, 'prioridade' => 1]);
    DB::table('tipo_ensaio')->insert(['nome_tipo_ensaio' => 'Físico-químico']);
    DB::table('variavel')->insert(['nome_variavel' => 'Temperatura', 'unidade' => '°C']);
    DB::table('variavel')->insert(['nome_variavel' => 'Teor de água', 'unidade' => 'mg/kg']);
});
echo "Demo temporária\nE-mail $email\nSenha $password\nAdmin admin@example.org\nSenha admin $adminPassword\n";
