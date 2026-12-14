function escapeCityHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getServiceImage(category, image) {
  const name = String(category || '').toLowerCase();
  if (name.includes('sofa') || name.includes('upholstery')) return 'Images/sofa-cleaning.svg';
  if (name.includes('washroom') || name.includes('bathroom')) return 'Images/washroom.jpg';
  if (name.includes('kitchen')) return 'Images/Kitchen.jpg';
  if (name.includes('flat') || name.includes('home')) return 'Images/DF.jpg';
  if (name.includes('car')) return 'Images/Car.jpg';
  if (name.includes('tank')) return 'Images/WT.jpg';
  if (name.includes('add-on')) return 'Images/add-on-services.svg';
  return image || 'Images/DF.jpg';
}

function getStartingPrice(serviceRows) {
  const prices = serviceRows
    .filter((row) => row.price !== null && row.price !== undefined && row.price !== '')
    .map((row) => Number(row.price))
    .filter((price) => Number.isFinite(price) && price >= 0);

  return prices.length ? Math.min(...prices) : null;
}

function renderCityServices(city, rows) {
  const groupedServices = new Map();

  rows.forEach((row) => {
    const category = row.category || row.title || row.name;
    if (!category) return;

    if (!groupedServices.has(category)) groupedServices.set(category, []);
    groupedServices.get(category).push(row);
  });

  const servicesContainer = document.getElementById('cityServices');
  if (!groupedServices.size) {
    servicesContainer.innerHTML = '<p class="city-services-empty">Services are not available for this city yet. Please check back soon.</p>';
    return;
  }

  servicesContainer.innerHTML = Array.from(groupedServices.entries()).map(([category, serviceRows]) => {
    const displayName = serviceRows[0].title || category;
    const price = getStartingPrice(serviceRows);
    const description = serviceRows.find((row) => row.description)?.description || 'Professional cleaning by trusted local experts.';
    const image = getServiceImage(category, serviceRows.find((row) => row.image)?.image);
    const serviceUrl = new URL('service.html', window.location.href);
    serviceUrl.searchParams.set('service', category);
    serviceUrl.searchParams.set('location', city.slug);

    return `
      <article class="booking-card city-service-card" data-image="${escapeCityHtml(image)}">
        <div class="card-overlay-content">
          <h3>${escapeCityHtml(displayName)}</h3>
          <p>${price === null ? escapeCityHtml(description) : `Starting from <strong>₹${price}</strong>.`}</p>
          <a href="${escapeCityHtml(serviceUrl.href)}" class="card-btn">View Services</a>
        </div>
      </article>
    `;
  }).join('');

  servicesContainer.querySelectorAll('.city-service-card').forEach((card) => {
    const image = new URL(card.dataset.image, window.location.href);
    if (image.protocol === 'http:' || image.protocol === 'https:') {
      card.style.backgroundImage = `url("${image.href}")`;
    }
  });
}

async function loadCityPage() {
  const pageContent = document.getElementById('cityPageContent');
  const errorNode = document.getElementById('cityPageError');
  const slug = new URLSearchParams(window.location.search).get('city');

  if (!slug) {
    errorNode.textContent = 'No city was specified. Please select a city from the home page.';
    errorNode.hidden = false;
    pageContent.hidden = true;
    return;
  }

  try {
    const city = await window.cityDirectory.getCityBySlug(slug);
    if (!city) {
      errorNode.textContent = 'This city is not available. Please select an active service city.';
      errorNode.hidden = false;
      pageContent.hidden = true;
      return;
    }

    const cityName = escapeCityHtml(city.name);
    document.title = `Cleaning Services in ${city.name} | DirtFree`;
    document.body.dataset.location = city.slug;
    document.getElementById('navCityLocation').textContent = `📍 ${cityName}`;
    document.getElementById('cityName').textContent = city.name;
    document.getElementById('cityNameHero').textContent = city.name;
    document.getElementById('cityDescription').textContent = city.description || `Professional home cleaning services across ${city.name}.`;

    const hero = document.getElementById('cityHero');
    const heroImage = new URL(city.hero_image || 'Images/banner_final.png', window.location.href);
    if (heroImage.protocol === 'http:' || heroImage.protocol === 'https:') {
      hero.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.5)), url("${heroImage.href}")`;
    }

    const latitude = Number(city.latitude);
    const longitude = Number(city.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new Error(`Map coordinates are missing or invalid for ${city.name}.`);
    }

    const mapQuery = `${latitude},${longitude}`;
    const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
    const openMapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
    document.getElementById('cityMap').src = mapUrl;
    document.getElementById('cityMap').title = `DirtFree ${city.name} location map`;
    document.getElementById('cityMapLink').href = openMapUrl;
    document.getElementById('cityMapSubtitle').textContent = `Find DirtFree service coverage in ${city.name}.`;

    const { data, error } = await window.supabase
      .from('services')
      .select('location, category, name, title, tier, price, image, description, active')
      .in('location', [city.slug, 'all'])
      .eq('active', true)
      .order('category', { ascending: true })
      .order('tier', { ascending: true });

    if (error) throw new Error(`Unable to load services: ${error.message}`);

    const locationRows = (data || []).filter((row) => row.location === city.slug);
    const allLocationRows = (data || []).filter((row) => row.location === 'all');
    const selectedRows = new Map();
    allLocationRows.forEach((row) => selectedRows.set(`${row.category}||${row.tier}`, row));
    locationRows.forEach((row) => selectedRows.set(`${row.category}||${row.tier}`, row));
    renderCityServices(city, Array.from(selectedRows.values()));
    pageContent.hidden = false;
    errorNode.hidden = true;
    errorNode.textContent = '';

    localStorage.setItem('selectedCity', city.name);
    sessionStorage.setItem('dirtfree-location', city.slug);
    if (window.cart) window.cart.setLocation(city.slug);
  } catch (error) {
    errorNode.textContent = error.message || 'Unable to load this city right now.';
    errorNode.hidden = false;
    pageContent.hidden = true;
    console.error('City page initialization failed:', error);
  }
}

document.addEventListener('DOMContentLoaded', loadCityPage);
