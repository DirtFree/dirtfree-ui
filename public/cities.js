let activeCitiesCache = null;

const LEGACY_CITIES = [
  {
    name: 'Ahmedabad',
    slug: 'ahmedabad',
    description: 'Professional home cleaning services across Ahmedabad.',
    latitude: 23.0225,
    longitude: 72.5714,
    hero_image: 'Images/Ahm.jpg',
    active: true
  },
  {
    name: 'Betul',
    slug: 'betul',
    description: 'Professional home cleaning services across Betul.',
    latitude: 21.9108,
    longitude: 77.9007,
    hero_image: 'Images/Betul.jpg',
    active: true
  },
  {
    name: 'Ghaziabad',
    slug: 'ghaziabad',
    description: 'Professional home cleaning services across Ghaziabad.',
    latitude: 28.6692,
    longitude: 77.4538,
    hero_image: 'Images/Ghaziabad.jpg',
    active: true
  },
  {
    name: 'Indore',
    slug: 'indore',
    description: 'Professional home cleaning services across Indore.',
    latitude: 22.7196,
    longitude: 75.8577,
    hero_image: 'Images/Indore.jpg',
    active: true
  }
];

function slugifyCityName(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function getActiveCities(forceRefresh = false) {
  if (!window.supabase) {
    throw new Error('Supabase is not initialized.');
  }

  if (forceRefresh || !activeCitiesCache) {
    const { data, error } = await window.supabase
      .from('cities')
      .select('id, name, slug, description, latitude, longitude, hero_image, active')
      .eq('active', true)
      .order('name', { ascending: true });

    if (error) {
      if (error.code === 'PGRST205') {
        console.warn('The public.cities table is missing. Showing the existing cities until supabase/cities-setup.sql is run.');
        activeCitiesCache = LEGACY_CITIES;
        return activeCitiesCache;
      }

      activeCitiesCache = null;
      throw new Error(`Unable to load cities: ${error.message}`);
    }

    activeCitiesCache = Array.isArray(data) ? data : [];
  }

  return activeCitiesCache;
}

async function getCityBySlug(slug) {
  const normalizedSlug = slugifyCityName(slug);
  const cities = await getActiveCities();
  return cities.find((city) => city.slug === normalizedSlug) || null;
}

function clearActiveCitiesCache() {
  activeCitiesCache = null;
}

window.cityDirectory = {
  getActiveCities,
  getCityBySlug,
  slugifyCityName,
  clearActiveCitiesCache
};
