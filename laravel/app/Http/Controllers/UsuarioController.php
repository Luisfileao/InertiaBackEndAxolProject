<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class UsuarioController extends Controller
{
    public function index(Request $request)
    {
        $empresa = $request->user()->id_empresa;
        $usuarios = User::where('id_empresa', $empresa)
            ->select('id_usuario', 'nome', 'perfil', 'ativo')
            ->orderBy('nome')->orderBy('id_usuario')->paginate(25);

        return Inertia::render('GestaoUsuarios', ['usuarios' => $usuarios]);
    }

    public function salvar(Request $request, ?int $id = null)
    {
        $empresa = $request->user()->id_empresa;
        abort_if($id === $request->user()->getKey(), 403);
        $dados = $request->validate([
            'nome' => 'required|string|max:255',
            'perfil' => 'required|in:admin,engenheiro,usuario',
            'ativo' => 'required|boolean',
            'email' => $id ? 'prohibited' : 'required|email|max:254',
            'password' => $id ? 'prohibited' : 'required|string|min:12|max:72|confirmed',
            'id_empresa' => 'prohibited',
        ]);
        DB::transaction(function () use ($empresa, $id, $dados, $request) {
            $user = $id ? User::where('id_empresa', $empresa)->lockForUpdate()->findOrFail($id) : new User;
            if (!$id) {
                $email = mb_strtolower(trim($dados['email']));
                $user->email_hash = User::emailHash($email);
                if (User::where('email_hash', $user->email_hash)->exists() || strlen($dados['password']) > 72) {
                    throw ValidationException::withMessages(['email' => 'Confira o e-mail e o limite de 72 bytes da senha.']);
                }
                $user->email_enc = encrypt($email);
                $user->senha_hash = Hash::make($dados['password']);
                $user->id_empresa = $empresa;
            }
            $user->nome = $dados['nome'];
            $user->perfil = $dados['perfil'];
            $user->ativo = $dados['ativo'];
            $user->save();
            \Illuminate\Support\Facades\Log::info('Cadastro alterado', [
                'id_empresa' => $empresa, 'id_usuario' => $request->user()->getKey(),
                'recurso' => 'usuario', 'registro' => $user->getKey(), 'acao' => $id ? 'alterar' : 'criar',
            ]);
        });

        return back();
    }
}
