import { createClient } from '@supabase/supabase-js'

const env =
  (typeof import.meta !== 'undefined' && import.meta.env) ||
  (typeof process !== 'undefined' ? process.env : undefined) ||
  {}

const supabaseUrl = env.VITE_SUPABASE_URL
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY

const missingVars = [
  !supabaseUrl && 'VITE_SUPABASE_URL',
  !supabaseAnonKey && 'VITE_SUPABASE_ANON_KEY',
].filter(Boolean)

if (missingVars.length > 0) {
  throw new Error(
    `[supabase] Faltan variables de entorno requeridas: ${missingVars.join(', ')}. Configúralas en .env antes de iniciar la aplicación.`
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
