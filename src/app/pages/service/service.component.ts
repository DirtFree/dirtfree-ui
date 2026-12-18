import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CartItem, City, ServiceRow } from '../../models';
import { CartService } from '../../services/cart.service';
import { DataService } from '../../services/data.service';

@Component({
  standalone: true,
  imports: [RouterLink],
  templateUrl: './service.component.html',
  styleUrl: './service.component.css'
})
export class ServiceComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(DataService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly cart = inject(CartService);
  cities: City[] = [];
  services: ServiceRow[] = [];
  categories: string[] = [];
  selectedCategory = '';
  location = '';
  cityName = '';
  loading = true;
  error = '';
  detailService: ServiceRow | null = null;

  get selectedServices(): ServiceRow[] {
    return this.services.filter((service) => service.category === this.selectedCategory);
  }

  get cartItems(): CartItem[] {
    return this.cart.items.filter((item) => item.location === this.location);
  }

  get cartCount(): number {
    return this.cartItems.reduce((count, item) => count + item.quantity, 0);
  }

  get cartTotal(): number {
    return this.cartItems.reduce((sum, item) => sum + (Number(item.price) || 0) * item.quantity, 0);
  }

  get hasCustomQuote(): boolean {
    return this.cartItems.some((item) => item.price === null);
  }

  async ngOnInit(): Promise<void> {
    try {
      this.cities = await this.data.getActiveCities();
      this.route.queryParamMap.subscribe((params) => {
        this.location = params.get('location') || this.cart.location;
        if (this.location) this.cart.setLocation(this.location);
        void this.loadServices(params.get('service') || undefined, params.get('search') || undefined);
      });
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Unable to load service locations.';
      this.loading = false;
    }
  }

  async changeCity(event: Event): Promise<void> {
    this.location = (event.target as HTMLSelectElement).value;
    if (!this.location) return;
    this.cart.setLocation(this.location);
    await this.loadServices(
      this.route.snapshot.queryParamMap.get('service') || undefined,
      this.route.snapshot.queryParamMap.get('search') || undefined
    );
  }

  selectCategory(category: string): void {
    this.selectedCategory = category;
  }

  categoryTitle(category: string): string {
    return this.services.find((service) => service.category === category)?.title || category;
  }

  cartItemFor(service: ServiceRow): CartItem | undefined {
    return this.cart.items.find((item) =>
      item.location === this.location && item.category === service.category && item.tier === service.tier
    );
  }

  addToCart(service: ServiceRow): void {
    if (!this.location) return;
    this.cart.add({
      location: this.location,
      category: service.category,
      name: service.title || service.category,
      tier: service.tier,
      price: service.price === null ? null : Number(service.price)
    });
  }

  increment(service: ServiceRow): void {
    const item = this.cartItemFor(service);
    if (item) this.cart.increment(item.key);
  }

  decrement(service: ServiceRow): void {
    const item = this.cartItemFor(service);
    if (item) this.cart.decrement(item.key);
  }

  removeFromCart(item: CartItem): void {
    this.cart.remove(item.key);
  }

  openDetails(service: ServiceRow): void {
    this.detailService = service;
  }

  closeDetails(): void {
    this.detailService = null;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeDetails();
  }

  imageFor(category: string, image: string | null): string {
    const value = category.toLowerCase();
    if (value.includes('sofa') || value.includes('upholstery')) return '/Images/sofa-cleaning.svg';
    if (value.includes('washroom') || value.includes('bathroom')) return '/Images/washroom.jpg';
    if (value.includes('kitchen')) return '/Images/Kitchen.jpg';
    if (value.includes('flat') || value.includes('home')) return '/Images/DF.jpg';
    if (value.includes('car')) return '/Images/Car.jpg';
    if (value.includes('tank')) return '/Images/WT.jpg';
    if (value.includes('add-on')) return '/Images/add-on-services.svg';
    if (!image) return '/Images/DF.jpg';
    return /^https?:\/\//i.test(image) || image.startsWith('/') ? image : `/${image}`;
  }

  private async loadServices(category?: string, search?: string): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cityName = this.cities.find((city) => city.slug === this.location)?.name || this.location;
    try {
      const rows = this.location ? await this.data.getServices(this.location) : [];
      const normalizedSearch = search?.trim().toLowerCase() || '';
      this.services = normalizedSearch
        ? rows.filter((service) =>
            [service.category, service.name, service.title, service.tier, service.description]
              .some((value) => String(value || '').toLowerCase().includes(normalizedSearch))
          )
        : rows;
      this.categories = [...new Set(this.services.map((service) => service.category))];
      this.selectedCategory = category && this.categories.includes(category)
        ? category
        : this.categories[0] || '';
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Unable to load services.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }
}
