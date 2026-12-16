<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;

class User extends Authenticatable
{
    protected $table = 'usuario';
    protected $primaryKey = 'id_usuario';
    protected $authPasswordName = 'senha_hash';
    protected $hidden = ['senha_hash', 'email_hash', 'email_enc'];
    public const CREATED_AT = 'criado_em';
    public const UPDATED_AT = 'alterado_em';

    public static function emailHash(string $email): string
    {
        $key = config('auth.email_key');
        abort_unless(is_string($key) && strlen($key) >= 32, 503, 'Configure SIARO_EMAIL_KEY.');
        return hash_hmac('sha256', mb_strtolower(trim($email)), $key);
    }
}
