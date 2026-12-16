<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class SessaoController extends Controller
{
    public function entrar(Request $request)
    {
        $dados = $request->validate(['email' => 'required|email|max:254', 'password' => 'required|string|max:512']);
        if (!Auth::attempt([
            'email_hash' => User::emailHash($dados['email']),
            'password' => $dados['password'],
            'ativo' => true,
        ])) {
            throw ValidationException::withMessages(['email' => 'Não foi possível entrar com esses dados.']);
        }
        $request->session()->regenerate();
        if ($request->expectsJson() && !$request->header('X-Inertia')) {
            return response()->json(['success' => true, 'data' => ['destino' => $request->session()->pull('url.intended', '/')]]);
        }
        return redirect()->intended(route('dashboard'));
    }

    public function sair(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        if ($request->expectsJson()) return response()->noContent();
        return redirect()->route('login');
    }
}
