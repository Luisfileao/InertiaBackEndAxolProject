<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;

class UserController extends Controller
{
    public function index()
    {
        $usuarios = User::all()->map(fn (User $user) => $this->formatarUsuario($user));

        return response()->json([
            'data' => $usuarios,
        ]);
    }

    public function store(Request $request)
    {
        $dados = $request->validate([
            'id_empresa' => 'required|integer',
            'email' => 'required|email',
            'senha' => 'required|string|min:6|max:12',
        ]);

        $emailFormatado = strtolower(trim($dados['email']));
        $emailHash = hash('sha256', $emailFormatado);

        if (User::where('email_hash', $emailHash)->exists()) {
            return response()->json([
                'message' => 'Este email já está cadastrado no sistema.',
            ], 422);
        }

        $user = User::create([
            'id_empresa' => $dados['id_empresa'],
            'email_hash' => $emailHash,
            'email_enc' => Crypt::encryptString($emailFormatado),
            'senha_hash' => Hash::make($dados['senha']),
        ]);

        return response()->json([
            'data' => $this->formatarUsuario($user),
        ], 201);
    }

    public function show(string $id)
    {
        $user = User::findOrFail($id);

        return response()->json([
            'data' => $this->formatarUsuario($user),
        ]);
    }

    public function update(Request $request, string $id)
    {
        $user = User::findOrFail($id);

        $dados = $request->validate([
            'id_empresa' => 'sometimes|integer',
            'email' => 'sometimes|email',
            'senha' => 'sometimes|nullable|string|min:6|max:12',
        ]);

        if (isset($dados['email'])) {
            $emailFormatado = strtolower(trim($dados['email']));
            $emailHash = hash('sha256', $emailFormatado);

            $emailEmUso = User::where('email_hash', $emailHash)
                ->where('id_usuario', '!=', $user->id_usuario)
                ->exists();

            if ($emailEmUso) {
                return response()->json([
                    'message' => 'Este email já está cadastrado no sistema.',
                ], 422);
            }

            $user->email_hash = $emailHash;
            $user->email_enc = Crypt::encryptString($emailFormatado);
        }

        if (isset($dados['id_empresa'])) {
            $user->id_empresa = $dados['id_empresa'];
        }

        if (!empty($dados['senha'])) {
            $user->senha_hash = Hash::make($dados['senha']);
        }

        $user->save();

        return response()->json([
            'data' => $this->formatarUsuario($user),
        ]);
    }

    public function destroy(string $id)
    {
        $user = User::findOrFail($id);
        $user->delete();

        return response()->json([
            'message' => 'Usuário removido com sucesso.',
        ]);
    }

    private function formatarUsuario(User $user): array
    {
        return [
            'id_usuario'          => $user->id_usuario,
            'id_empresa'          => $user->id_empresa,
            'email'               => $user->email_enc ? Crypt::decryptString($user->email_enc) : null,
            'email_verificado_em' => $user->email_verificado_em,
            'criado_em'           => $user->criado_em,
            'alterado_em'         => $user->alterado_em,
        ];
    }
}