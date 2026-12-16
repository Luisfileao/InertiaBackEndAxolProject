export interface LoginCredentials {
  email: string
  senha: string
}

export interface UserData {
  id: number
  empresa_id: number
}

export interface AuthData {
  token: string
  token_type: string
  user: UserData
}

export interface LoginResponse {
  success: boolean
  message: string
  data: AuthData
}

export interface ForgotPasswordResponse {
  success: boolean
  message: string
  retry_after?: number
  errors?: Record<string, string[]>
}

export interface ResetPasswordResponse {
  success: boolean
  message: string
  errors?: Record<string, string[]>
}

export interface TrocarPropriaSenhaResponse {
  success: boolean
  message: string
  errors?: Record<string, string[]>
}
