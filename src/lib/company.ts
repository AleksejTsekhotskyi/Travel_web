import { getSupabase } from './supabase';

export type CompanySettings = {
  company_name: string;
  description: string;
  phone: string;
  whatsapp_number: string;
  email: string;
  address: string;
  website: string;
  telegram: string;
  instagram: string;
  working_hours: string;
  hero_kicker: string;
  hero_title: string;
  hero_subtitle: string;
  about_title: string;
  about_text: string;
};

const defaults: CompanySettings = {
  company_name: 'ATLAS', description: '', phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || '',
  whatsapp_number: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '',
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '', address: '', website: '',
  telegram: process.env.NEXT_PUBLIC_TELEGRAM_URL || '', instagram: '', working_hours: 'Ежедневно, 09:00–20:00',
  hero_kicker: 'ПУТЕШЕСТВИЯ ИЗ ТАШКЕНТА', hero_title: 'Мир ближе, чем кажется',
  hero_subtitle: 'Продуманные маршруты, сильные впечатления и забота на каждом этапе пути.',
  about_title: 'Хорошая поездка начинается с правильного человека рядом.',
  about_text: 'Мы собираем маршруты так, чтобы вам оставалось только быть в моменте. Личная поддержка, проверенные партнёры и внимание к каждой детали.',
};

export async function getCompanySettings(): Promise<CompanySettings> {
  const db = getSupabase();
  if (!db) return defaults;
  const { data, error } = await db.from('company_settings').select('*').eq('id', true).maybeSingle();
  if (error || !data) return defaults;
  return { ...defaults, ...data };
}
