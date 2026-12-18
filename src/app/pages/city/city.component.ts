import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { City, ServiceRow } from '../../models';
import { CartService } from '../../services/cart.service';
import { DataService } from '../../services/data.service';

interface CityService {
  category: string;
  title: string;
  description: string;
  image: string;
  price: number | null;
}

@Component({
  standalone: true,
  imports: [RouterLink],
  templateUrl: './city.component.html',
  styleUrl: './city.component.css'
})
export class CityComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(DataService);
  private readonly cart = inject(CartService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly changeDetector = inject(ChangeDetectorRef);
  city: City | null = null;
  services: CityService[] = [];
  loading = true;
  error = '';

  get heroBackground(): string {
    if (!this.city?.hero_image) return '';
    const heroImage = /^https?:\/\//i.test(this.city.hero_image) || this.city.hero_image.startsWith('/')
      ? this.city.hero_image
      : `/${this.city.hero_image}`;
    return `linear-gradient(rgba(5,14,25,.12),rgba(5,14,25,.12)),url("${heroImage}")`;
  }

  get mapEmbed(): SafeResourceUrl {
    if (!this.city) return this.sanitizer.bypassSecurityTrustResourceUrl('about:blank');
    const query = encodeURIComponent(`${this.city.latitude},${this.city.longitude}`);
    return this.sanitizer.bypassSecurityTrustResourceUrl(`https://maps.google.com/maps?q=${query}&t=&z=13&ie=UTF8&iwloc=&output=embed`);
  }

  get mapLink(): string {
    if (!this.city) return '#';
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${this.city.latitude},${this.city.longitude}`)}`;
  }

  async ngOnInit(): Promise<void> {
    try {
      const slug = this.route.snapshot.paramMap.get('slug') || '';
      this.city = await this.data.getCity(slug);
      if (!this.city) {
        this.error = 'This city is not available. Please select an active service city.';
        return;
      }
      this.cart.setLocation(this.city.slug);
      document.title = `Cleaning Services in ${this.city.name} | DirtFree`;
      this.services = this.groupServices(await this.data.getServices(this.city.slug));
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Unable to load this city right now.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  private groupServices(rows: ServiceRow[]): CityService[] {
    const groups = new Map<string, ServiceRow[]>();
    rows.forEach((row) => {
      if (!groups.has(row.category)) groups.set(row.category, []);
      groups.get(row.category)?.push(row);
    });
    return [...groups.entries()].map(([category, items]) => {
      const prices = items
        .filter((item) => item.price !== null && item.price !== undefined)
        .map((item) => Number(item.price))
        .filter((price) => Number.isFinite(price) && price >= 0);
      return {
        category,
        title: items[0]?.title || category,
        description: items.find((item) => item.description)?.description || 'Professional cleaning by trusted local experts.',
        image: this.imageFor(category, items.find((item) => item.image)?.image || null),
        price: prices.length ? Math.min(...prices) : null
      };
    });
  }

  private imageFor(category: string, fallback: string | null): string {
    const value = category.toLowerCase();
    if (value.includes('sofa') || value.includes('upholstery')) return '/Images/sofa-cleaning.svg';
    if (value.includes('washroom') || value.includes('bathroom')) return '/Images/washroom.jpg';
    if (value.includes('kitchen')) return '/Images/Kitchen.jpg';
    if (value.includes('flat') || value.includes('home')) return '/Images/DF.jpg';
    if (value.includes('car')) return '/Images/Car.jpg';
    if (value.includes('tank')) return '/Images/WT.jpg';
    if (value.includes('add-on')) return '/Images/AOS.jpg';
    if (!fallback) return '/Images/DF.jpg';
    return /^https?:\/\//i.test(fallback) || fallback.startsWith('/') ? fallback : `/${fallback}`;
  }
}
