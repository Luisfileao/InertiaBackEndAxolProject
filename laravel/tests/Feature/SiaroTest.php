<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SiaroTest extends TestCase
{
    use DatabaseTransactions;

    private User $user;

    public function test_paginas_originais_entregues_por_inertia(): void
    {
        $paginas = require base_path('routes/paginas.php');
        $version = $this->get('/login')->assertOk()->viewData('page')['version'];
        $this->assertCount(26, $paginas);
        foreach ($paginas as $nome => [$uri, $componente]) {
            $url = preg_replace('/\{[^}]+\}/', '1', $uri);
            if (!in_array($nome, ['login', 'forgot-password', 'reset-password'], true)) {
                $this->actingAs($this->user);
            }
            $resposta = $this->get($url, ['X-Inertia' => 'true', 'X-Inertia-Version' => (string) $version])
                ->assertOk()->assertHeader('X-Inertia', 'true')
                ->assertJsonPath('component', $componente)
                ->assertJsonPath('props.navegacao.nome', $nome);
            if (in_array($nome, ['dashboard', 'transformer-report'], true)) {
                $resposta->assertJsonStructure(['props' => [$nome === 'dashboard' ? 'painel' : 'ficha']])
                    ->assertJsonMissing(['numero_serie' => 'TR-2']);
            }
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        if (DB::getDriverName() !== 'pgsql' || getenv('SIARO_TEST_CLUSTER') !== 'temporary') {
            $this->markTestSkipped('Execute bash tests/postgres.sh com o SQL da equipe.');
        }
        foreach ([1, 2] as $id) {
            DB::table('empresa')->insert(['id_empresa' => $id, 'nome' => 'Empresa '.$id]);
            DB::table('subestacao')->insert(['id_empresa' => $id, 'id_subestacao' => $id, 'nome' => 'SE'.$id]);
            DB::table('equipamento')->insert(['id_empresa' => $id, 'id_subestacao' => $id, 'id_equipamento' => $id, 'tipo' => 'transformador', 'numero_serie' => 'TR-'.$id]);
            DB::table('transformador')->insert(['id_equipamento' => $id, 'sigla_equipamento' => 'TR']);
            DB::table('componente')->insert(['id_equipamento' => $id, 'id_componente' => $id, 'tipo' => 'comutador']);
            DB::table('comutador')->insert(['id_componente' => $id]);
        }
        DB::table('tipo_ensaio')->insert(['id_tipo_ensaio' => 1, 'nome_tipo_ensaio' => 'Teste']);
        DB::table('variavel')->insert(['id_variavel' => 1, 'nome_variavel' => 'Teste']);
        $this->user = User::forceCreate([
            'id_empresa' => 1, 'nome' => 'Teste', 'perfil' => 'engenheiro',
            'email_enc' => encrypt('teste@example.org'), 'email_hash' => User::emailHash('teste@example.org'),
            'senha_hash' => Hash::make('teste-local'), 'ativo' => true,
        ]);
    }

    public function test_login_e_logout(): void
    {
        $this->get('/')->assertRedirect('/login');
        $this->get('/login')->assertOk();
        $this->post('/login', ['email' => 'TESTE@example.org', 'password' => 'teste-local'])->assertRedirect('/');
        $this->assertAuthenticatedAs($this->user);
        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_subestacoes_e_filtros_da_empresa(): void
    {
        $this->actingAs($this->user);
        $this->get('/gestao')->assertOk()->assertSee('TR-1')->assertDontSee('TR-2');
        $this->get('/gestao?busca=outra')->assertOk()->assertDontSee('TR-1');
        $this->get('/gestao/subestacoes')->assertOk()->assertSee('SE1')->assertDontSee('SE2');
        $this->get('/gestao/subestacoes?nome=outra')->assertOk()->assertDontSee('SE1');
        $this->get('/gestao/transformadores?id_subestacao=1')->assertOk()->assertSee('TR-1');
        $this->get('/gestao/transformadores?id_subestacao=2')->assertOk()->assertDontSee('TR-1')->assertDontSee('TR-2');
        $csv = $this->get('/transformadores/exportar?id_subestacao=2')->streamedContent();
        $this->assertStringNotContainsString('TR-1', $csv);
        $this->assertStringNotContainsString('TR-2', $csv);
        DB::table('empresa')->where('id_empresa', 1)->update(['ativo' => false]);
        $this->get('/gestao/subestacoes')->assertForbidden();
        $this->get('/gestao/transformadores')->assertForbidden();
        $this->post('/logout')->assertRedirect('/login');
    }

    public function test_csv_subestacoes_respeita_empresa_busca_e_coordenadas(): void
    {
        $this->actingAs($this->user);
        DB::table('subestacao')->where('id_empresa', 1)->update(['referencia' => '=Teste', 'latitude' => -20]);
        $csv = $this->get('/subestacoes/exportar?search=SE')->assertOk()->streamedContent();
        $this->assertStringContainsString("SE1;'=Teste;-20", $csv);
        $this->assertStringNotContainsString('SE2', $csv);
        $this->assertStringNotContainsString('SE1', $this->get('/subestacoes/exportar?search=0')->streamedContent());
    }

    public function test_empresa_e_exportacao(): void
    {
        $this->actingAs($this->user);
        $this->get('/gestao/transformadores')->assertOk()->assertSee('TR-1')->assertDontSee('TR-2');
        $this->get('/transformadores/1')->assertOk();
        $this->get('/transformadores/2')->assertNotFound();
        $csv = $this->get('/transformadores/exportar')->assertOk()->streamedContent();
        $this->assertStringContainsString('TR-1', $csv);
        $this->assertStringNotContainsString('TR-2', $csv);
        $this->assertStringNotContainsString('TR-1', $this->get('/transformadores/exportar?serial=outra')->streamedContent());
    }

    public function test_ensaio_por_componente_e_perfil(): void
    {
        $this->actingAs($this->user);
        $url = '/transformadores/1/ensaios';
        $data = ['id_componente' => 1, 'data_ensaio' => '2024-03-01', 'id_tipo_ensaio' => 1,
            'medidas' => [['id_variavel' => 1, 'valor' => '1,234567']]];
        $this->post($url, ['id_componente' => 2] + $data)->assertNotFound();
        $this->post($url, ['data_ensaio' => '2999-01-01'] + $data)->assertSessionHasErrors('data_ensaio');
        $this->assertDatabaseCount('ensaio', 0);
        $this->post($url, $data)->assertRedirect('/transformadores/1');
        $this->assertDatabaseHas('ensaio_variavel', ['valor' => '1.234567']);
        $this->get('/transformadores/1')->assertOk()->assertSee('1.234567');
        $link = \Illuminate\Support\Facades\URL::temporarySignedRoute('ensaio.relatorio', now()->addHours(24),
            ['ensaio' => DB::table('ensaio')->value('id_ensaio')], absolute: false);
        $this->get($link)->assertOk()->assertSee('1.234567');
        $this->get($link.'&adicional=1')->assertForbidden();
        $this->user->id_empresa = 2;
        $this->get($link)->assertNotFound();
        $this->user->id_empresa = 1;
        $this->travel(25)->hours();
        $this->get($link)->assertForbidden();
        $this->travelBack();
        $this->user->perfil = 'usuario';
        $this->post($url, $data)->assertForbidden();
        $this->assertDatabaseCount('ensaio', 1);
    }

    public function test_cadastros_tecnicos(): void
    {
        $this->actingAs($this->user);
        foreach (['subestacao','equipamento','componente'] as $table) {
            DB::statement("ALTER TABLE $table ALTER COLUMN id_$table RESTART WITH 10");
        }
        foreach (['transformadores','subestacoes','componentes','comutador','tr-reserva'] as $modulo) {
            $this->get('/cadastros/'.$modulo)->assertOk()->assertDontSee('TR-2');
        }
        $this->post('/cadastros/subestacoes', ['nome' => 'SE nova'])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertDatabaseHas('subestacao', ['id_empresa' => 1, 'id_subestacao' => 10]);
        $this->patch('/cadastros/subestacoes/2', ['nome' => 'Externa'])->assertNotFound();
        $trafo = ['id_subestacao' => 10, 'ativo' => true, 'sigla_equipamento' => 'TR', 'potencia_mva' => '23.45', 'numero_serie' => 'NOVO'];
        $this->post('/cadastros/transformadores', ['id_subestacao' => 2] + $trafo)->assertSessionHasErrors('id_subestacao');
        $this->post('/cadastros/transformadores', $trafo)->assertRedirect();
        $this->assertDatabaseHas('transformador', ['id_equipamento' => 10, 'potencia_mva' => '23.45']);
        $this->patch('/cadastros/transformadores/10', ['potencia_mva' => '50'] + $trafo)->assertRedirect();
        $this->assertDatabaseHas('transformador', ['id_equipamento' => 10, 'potencia_mva' => '50']);
        $item = ['id_equipamento' => 10, 'ativo' => true, 'tipo' => 'comutador', 'modelo' => 'OLTC'];
        $this->post('/cadastros/comutador', $item)->assertRedirect();
        $this->assertDatabaseHas('comutador', ['id_componente' => 10, 'modelo' => 'OLTC']);
        $this->patch('/cadastros/componentes/10', ['id_equipamento' => 1] + $item)->assertSessionHasErrors('tipo');
        $this->post('/cadastros/tr-reserva', ['id_equipamento_principal' => 1, 'id_equipamento_reserva' => 10])->assertRedirect();
        $this->assertDatabaseHas('contingencia', ['id_equipamento_principal' => 1, 'id_equipamento_reserva' => 10]);
        $this->post('/cadastros/tr-reserva', ['id_equipamento_principal' => 1, 'id_equipamento_reserva' => 2])->assertSessionHasErrors('id_equipamento_reserva');
        $this->user->perfil = 'usuario';
        $this->post('/cadastros/transformadores', $trafo)->assertForbidden();
    }

    public function test_administracao_da_empresa(): void
    {
        $this->actingAs($this->user);
        $this->get('/gestao/usuarios')->assertForbidden();
        $this->get('/cadastros/contratos')->assertForbidden();
        $this->user->perfil = 'admin';
        $this->get('/gestao/usuarios')->assertOk()->assertDontSee('senha_hash')->assertDontSee('email_enc');
        $this->get('/cadastros/empresas')->assertOk()->assertDontSee('Empresa 2');
        $this->post('/cadastros/contratos', ['data_inicio' => '2025-12-01', 'data_fim' => '2027-10-01', 'limite_equipamentos' => 30])->assertRedirect();
        $this->assertDatabaseHas('contrato', ['id_empresa' => 1, 'limite_equipamentos' => 30]);
        $campos = ['nome' => 'Pessoa', 'perfil' => 'usuario', 'ativo' => true];
        $this->post('/usuarios', $campos + ['email' => 'novo@example.org', 'password' => 'provisorio-123', 'password_confirmation' => 'provisorio-123'])->assertRedirect();
        $novo = User::where('email_hash', User::emailHash('novo@example.org'))->firstOrFail();
        $this->assertSame(1, $novo->id_empresa);
        $this->assertTrue(Hash::check('provisorio-123', $novo->senha_hash));
        $this->patch('/usuarios/'.$this->user->getKey(), $campos)->assertForbidden();
        $this->patch('/usuarios/'.$novo->getKey(), ['ativo' => false] + $campos)->assertRedirect();
        $this->assertFalse((bool) $novo->refresh()->ativo);
        DB::table('usuario')->where('id_usuario', $novo->getKey())->update(['id_empresa' => 2]);
        $this->patch('/usuarios/'.$novo->getKey(), $campos)->assertNotFound();
        $this->get('/gestao/usuarios')->assertDontSee('Pessoa');
    }

    public function test_leituras_e_gravacoes_da_interface_original(): void
    {
        $this->getJson('/api/transformadores')->assertUnauthorized();
        $this->actingAs($this->user);
        $this->getJson('/api/dashboard/kpis')->assertOk()->assertSee('TR-1')->assertDontSee('TR-2');
        $this->getJson('/api/transformadores')->assertOk()->assertJsonPath('data.total', 1);
        $this->getJson('/api/relatorio/2')->assertNotFound();
        $this->getJson('/api/users')->assertForbidden();
        DB::statement('ALTER TABLE equipamento ALTER COLUMN id_equipamento RESTART WITH 10');
        $dados = ['serial' => 'TR-ANTIGO', 'equipamento' => 'TF', 'subestacao_nome' => 'SE1',
            't_primaria' => '138KV', 't_secundaria' => '13,8', 'potencia' => '25000'];
        $this->postJson('/api/transformadores', $dados)->assertOk()->assertJsonPath('success', true);
        $this->assertDatabaseHas('transformador', ['potencia_mva' => '25', 'tensao_maior_kv' => '138']);
        $this->getJson('/api/transformadores?serial=ANTIGO')->assertJsonPath('data.total', 1);
        $this->patchJson('/api/transformadores/2', $dados)->assertNotFound();
        $this->postJson('/api/transformadores', ['subestacao_nome' => 'SE2'] + $dados)->assertUnprocessable();
        $this->user->perfil = 'usuario';
        $this->patchJson('/api/subestacoes/1', ['nome' => 'Alterada'])->assertForbidden();
    }
}
