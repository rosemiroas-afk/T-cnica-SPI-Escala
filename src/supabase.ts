import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://hdxgkrqpuuxfqlhxbziy.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhkeGdrcnFwdXV4ZnFsaHhieml5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNzA0NTMsImV4cCI6MjEwODk0NjQ1M30.kR9vks1giK7W1gVHYRPhLXb812OWWRwhUpjABnIPEas';

export const SUPABASE_TABLES = {
  usuarios: 'usuarios_regional_spi',
  escalas: 'escalas_regional_spi',
  solicitacoes_folga: 'solicitacoes_folga_regional_spi',
  banco_horas: 'banco_horas_regional_spi'
} as const;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storageKey: 'REGIONAL_SPI_supabase_auth',
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false
  },
  global: {
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache'
    }
  }
});