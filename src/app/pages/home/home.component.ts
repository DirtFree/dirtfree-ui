import { ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { City, ServiceRow } from '../../models';
import { CartService } from '../../services/cart.service';
import { DataService } from '../../services/data.service';

interface ServiceCard {
  category: string;
  title: string;
  description: string;
  image: string;
  price: number | null;
}

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  private readonly data = inject(DataService);
  private readonly cart = inject(CartService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  cities: City[] = [];
  serviceCards: ServiceCard[] = [];
  searchableServiceRows: ServiceRow[] = [];
  error = '';
  openFaqIndex = -1;
  searchQuery = '';
  searchSuggestionsOpen = false;
  readonly faqs = [
    { question: 'How do I book a cleaning service?', answer: 'Choose your city and service, add the option you need to your cart, and complete the booking form with a convenient date and time.' },
    { question: 'What areas do you service?', answer: 'We currently provide professional cleaning services in the cities listed in our city selector. We are expanding to more locations over time.' },
    { question: 'Are your cleaning products safe for pets and children?', answer: 'We use eco-friendly cleaning agents selected to be safe for your family and pets.' },
    { question: 'Do I need to be home during the cleaning?', answer: 'It is entirely up to you. Our cleaners are vetted and trained for your peace of mind.' },
    { question: 'Do you bring your own cleaning supplies?', answer: 'Yes, we bring the necessary cleaning supplies and equipment. Let us know if you prefer specific products.' },
    { question: 'How long does a typical cleaning take?', answer: 'Duration depends on home size and service type. The service options show an estimated duration when available.' },
    { question: 'Is your service guaranteed?', answer: 'We aim for a high-quality finish. Please contact our support team if anything needs attention after your service.' }
  ];

  toggleFaq(index: number): void {
    this.openFaqIndex = this.openFaqIndex === index ? -1 : index;
  }

  get matchingServiceCards(): ServiceRow[] {
    const query = this.searchQuery.trim().toLowerCase();
    if (!query) return [];
    const location = this.cart.location;
    const matchingRows = new Map<string, ServiceRow>();
    for (const service of this.searchableServiceRows) {
      if (location && service.location !== 'all' && service.location !== location) continue;
      const key = `${service.category}||${service.tier}`;
      if (!matchingRows.has(key) || service.location === location) matchingRows.set(key, service);
    }
    return [...matchingRows.values()]
      .filter((service) => [
        service.title,
        service.name,
        service.category,
        service.tier,
        service.description,
        service.details_summary
      ].some((value) => value?.toLowerCase().includes(query)))
      .slice(0, 6);
  }

  selectSearchService(service: ServiceRow): void {
    this.searchSuggestionsOpen = false;
    void this.router.navigate(['/service'], { queryParams: this.serviceQuery(service.category) });
  }

  @HostListener('document:click', ['$event'])
  closeSearchSuggestions(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('.marketplace-search-wrap')) {
      this.searchSuggestionsOpen = false;
    }
  }

  searchServices(): void {
    const query = this.searchQuery.trim();
    if (!query) return;
    this.searchSuggestionsOpen = false;
    void this.router.navigate(['/service'], {
      queryParams: {
        search: query,
        ...(this.cart.location ? { location: this.cart.location } : {})
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.cart.location$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.changeDetector.detectChanges();
    });
    try {
      const [cities, rows] = await Promise.all([
        this.data.getActiveCities(),
        this.data.getServices()
      ]);
      this.cities = cities;
      this.searchableServiceRows = rows;
      this.serviceCards = this.groupServices(rows);
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Unable to load home page data.';
    } finally {
      this.changeDetector.detectChanges();
    }
  }

  selectCity(city: City): void {
    this.cart.setLocation(city.slug);
  }

  serviceQuery(category: string): Record<string, string> {
    const query: Record<string, string> = { service: category };
    if (this.cart.location) query['location'] = this.cart.location;
    return query;
  }

  private groupServices(rows: ServiceRow[]): ServiceCard[] {
    const groups = new Map<string, ServiceRow[]>();
    for (const row of rows) {
      if (!groups.has(row.category)) groups.set(row.category, []);
      groups.get(row.category)?.push(row);
    }
    return [...groups.entries()].map(([category, items]) => {
      const prices = items
        .filter((item) => item.price !== null && item.price !== undefined)
        .map((item) => Number(item.price))
        .filter((price) => Number.isFinite(price) && price >= 0);
      return {
        category,
        title: items[0]?.title || category,
        description: items.find((item) => item.description)?.description || 'Professional cleaning by trusted local experts.',
        image: this.serviceImage(category, items.find((item) => item.image)?.image || null),
        price: prices.length ? Math.min(...prices) : null
      };
    });
  }

  private serviceImage(category: string, image: string | null): string {
    const value = category.toLowerCase();
    if (value.includes('sofa') || value.includes('upholstery')) return '/Images/sofa-cleaning.svg';
    if (value.includes('washroom') || value.includes('bathroom')) return '/Images/washroom.jpg';
    if (value.includes('kitchen')) return '/Images/Kitchen.jpg';
    if (value.includes('flat') || value.includes('home')) return '/Images/DF.jpg';
    if (value.includes('car')) return '/Images/Car.jpg';
    if (value.includes('tank')) return '/Images/WT.jpg';
    if (value.includes('add-on')) return '/Images/AOS.jpg';
    if (!image) return '/Images/DF.jpg';
    return /^https?:\/\//i.test(image) || image.startsWith('/') ? image : `/${image}`;
  }
}
