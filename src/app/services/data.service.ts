import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { City, ServiceRow } from '../models';

const SUPABASE_URL = 'https://rdijnlypifcikgfxvsfp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_3vLlZ-8cIA_b-rDkzWJ7Gg_6O3Aid-Q';

const LEGACY_CITIES: City[] = [
  { name: 'Ahmedabad', slug: 'ahmedabad', description: 'Professional home cleaning services across Ahmedabad.', latitude: 23.0225, longitude: 72.5714, hero_image: 'Images/Ahm.jpg', active: true },
  { name: 'Betul', slug: 'betul', description: 'Professional home cleaning services across Betul.', latitude: 21.9108, longitude: 77.9007, hero_image: 'Images/Betul.jpg', active: true },
  { name: 'Chennai', slug: 'chennai', description: 'Professional home cleaning services across Chennai.', latitude: 13.0827, longitude: 80.2707, hero_image: 'Images/Chennai.jpg', active: true },
  { name: 'Ghaziabad', slug: 'ghaziabad', description: 'Professional home cleaning services across Ghaziabad.', latitude: 28.6692, longitude: 77.4538, hero_image: 'Images/Ghaziabad.jpg', active: true },
  { name: 'Indore', slug: 'indore', description: 'Professional home cleaning services across Indore.', latitude: 22.7196, longitude: 75.8577, hero_image: 'Images/Indore.jpg', active: true }
];

@Injectable({ providedIn: 'root' })
export class DataService {
  readonly supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  private citiesCache: City[] | null = null;

  async getActiveCities(forceRefresh = false): Promise<City[]> {
    if (!forceRefresh && this.citiesCache) return this.citiesCache;

    const { data, error } = await this.supabase
      .from('cities')
      .select('id, name, slug, description, latitude, longitude, hero_image, active')
      .eq('active', true)
      .order('name', { ascending: true });

    if (error?.code === 'PGRST205') {
      console.warn('public.cities is missing; using the built-in city list until supabase/cities-setup.sql is run.');
      this.citiesCache = LEGACY_CITIES;
      return this.citiesCache;
    }
    if (error) throw new Error(`Unable to load cities: ${error.message}`);

    this.citiesCache = (data || []) as City[];
    return this.citiesCache;
  }

  async getCity(slug: string): Promise<City | null> {
    const normalized = this.slugify(slug);
    return (await this.getActiveCities()).find((city) => city.slug === normalized) || null;
  }

  async getServices(location?: string, category?: string): Promise<ServiceRow[]> {
    let query = this.supabase
      .from('services')
      .select('id, location, category, name, title, tier, price, duration, image, description, details_summary, included, excluded, badge, rating, reviews, active')
      .eq('active', true)
      .order('category', { ascending: true })
      .order('tier', { ascending: true });

    if (location) query = query.in('location', [location, 'all']);
    if (category) query = query.eq('category', category);

    const { data, error } = await query;
    if (error) throw new Error(`Unable to load services: ${error.message}`);

    const rows = (data || []) as ServiceRow[];
    if (!location) return rows;

    const selected = new Map<string, ServiceRow>();
    rows.filter((row) => row.location === 'all').forEach((row) => selected.set(`${row.category}||${row.tier}`, row));
    rows.filter((row) => row.location === location).forEach((row) => selected.set(`${row.category}||${row.tier}`, row));
    return [...selected.values()];
  }

  slugify(value: string): string {
    return String(value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  clearCityCache(): void {
    this.citiesCache = null;
  }
}
