import { getSupabase } from './supabase';
import { tours as demoTours, type Tour } from './tours';
type DbTour = {
  slug: string;
  title: string;
  country: string;
  route: string;
  duration_days: number;
  duration_nights: number;
  price: number;
  currency: string;
  departure_date: string;
  return_date: string;
  description: string;
  gallery: string[];
  itinerary: string[];
  included: string[];
  excluded: string[];
};
const tourFields =
  'slug,title,country,route,duration_days,duration_nights,price,currency,departure_date,return_date,description,gallery,itinerary,included,excluded';
function fromDb(t: DbTour): Tour {
  return {
    slug: t.slug,
    title: t.title,
    country: t.country,
    route: t.route,
    days: t.duration_days,
    nights: t.duration_nights,
    price: Number(t.price),
    currency: t.currency,
    start: t.departure_date,
    end: t.return_date,
    description: t.description,
    image:
      t.gallery?.[0] || demoTours.find((d) => d.slug === t.slug)?.image || '',
    program: t.itinerary || [],
    included: t.included || [],
    excluded: t.excluded || [],
  };
}
export async function getTours(): Promise<Tour[]> {
  const db = getSupabase();
  // Public pages can fall back to sample content when Supabase is unavailable.
  if (!db) return demoTours;
  const { data, error } = await db
    .from('tours')
    .select(tourFields)
    .eq('status', 'published')
    .is('deleted_at', null)
    .order('departure_date');
  if (error) {
    console.error('tours_read_failed', error.code);
    return demoTours;
  }
  return (data as DbTour[]).map(fromDb);
}
export async function getTour(slug: string): Promise<Tour | undefined> {
  return (await getTours()).find((t) => t.slug === slug);
}
export async function getPublishedTour(
  slug: string,
): Promise<Tour | undefined> {
  const db = getSupabase();
  if (!db) return undefined;
  const { data, error } = await db
    .from('tours')
    .select(tourFields)
    .eq('slug', slug)
    .eq('status', 'published')
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  return data ? fromDb(data as DbTour) : undefined;
}
