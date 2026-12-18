import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { City, ServiceRow } from '../../models';
import { DataService } from '../../services/data.service';
import { SeasonalTheme, ThemeService } from '../../services/theme.service';

interface AdminOrder {
  id: number | string;
  service?: string | null;
  location?: string | null;
  date?: string | null;
  slot?: string | null;
  total?: number | string | null;
  status?: string | null;
  order_status?: string | null;
  status_text?: string | null;
  state?: string | null;
  created_at?: string | null;
  cart_items?: string | AdminOrderItem[] | null;
  cartItems?: string | AdminOrderItem[] | null;
  customer_name?: string | null;
  customerName?: string | null;
  name?: string | null;
  customer_phone?: string | null;
  phone?: string | null;
  userPhone?: string | null;
  address?: string | null;
  user?: {
    full_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    mobile?: string | null;
  } | null;
}

type OrderStatusField = 'status' | 'order_status' | 'status_text' | 'state';

interface AdminOrderItem {
  service?: string | null;
  category?: string | null;
  name?: string | null;
  tier?: string | null;
  quantity?: number | string | null;
  price?: number | string | null;
}

interface OrderCityOption {
  value: string;
  label: string;
  aliases: string[];
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css'
})
export class AdminComponent implements OnInit {
  private readonly data = inject(DataService);
  private readonly fb = inject(FormBuilder);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly themeService = inject(ThemeService);
  authenticated = false;
  loading = false;
  saving = false;
  savingService = false;
  savingTheme = false;
  message = '';
  themeMessage = '';
  serviceSaveMessage = '';
  serviceSaveError = false;
  tab: 'orders' | 'services' | 'cities' = 'orders';
  cities: City[] = [];
  services: ServiceRow[] = [];
  orders: AdminOrder[] = [];
  orderCityFilter = 'all';
  orderSearch = '';
  serviceLocationFilter = 'all';
  serviceTitleFilter = 'all';
  editingCityId: number | undefined;
  editingServiceId: number | undefined;
  slugEdited = false;
  activeCityCount = 0;
  seasonalThemeMenuOpen = false;
  savingSeasonalTheme = false;
  seasonalThemeMessage = '';
  readonly seasonalThemeOptions = [
    { value: 'none', label: 'Off' },
    { value: 'christmas', label: 'Christmas' },
    { value: 'diwali', label: 'Diwali' },
    { value: 'holi', label: 'Holi' }
  ] as const;

  get selectedSeasonalThemeLabel(): string {
    return this.seasonalThemeOptions.find((option) => option.value === this.themeService.seasonalTheme)?.label || 'Off';
  }

  get doneOrderCount(): number {
    return this.orders.filter((order) => this.orderStatus(order) === 'done' || this.orderStatus(order) === 'completed').length;
  }

  get pendingOrderCount(): number {
    return this.orders.length - this.doneOrderCount;
  }

  get orderCityCount(): number {
    return new Set(this.orders.map((order) => String(order.location || 'Unknown').trim())).size;
  }

  get serviceLocationOptions(): Array<{ value: string; label: string }> {
    const options = new Map<string, string>();
    for (const city of this.cities.filter((item) => item.active)) {
      options.set(city.slug.trim().toLowerCase(), city.name);
    }
    for (const service of this.services) {
      const location = this.normalizeServiceLocation(service.location);
      if (location && location !== 'all' && !options.has(location)) {
        const city = this.cities.find((item) => item.slug.trim().toLowerCase() === location);
        options.set(location, city?.name || this.capitalize(location));
      }
    }
    return [...options.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((first, second) => first.label.localeCompare(second.label));
  }

  get serviceTitleOptions(): string[] {
    return [...new Set(this.services.map((service) => String(service.title || '').trim()).filter(Boolean))]
      .sort((first, second) => first.localeCompare(second));
  }

  get filteredServices(): ServiceRow[] {
    return this.services.filter((service) =>
      (this.serviceLocationFilter === 'all' || this.normalizeServiceLocation(service.location) === this.serviceLocationFilter) &&
      (this.serviceTitleFilter === 'all' || String(service.title || '').trim() === this.serviceTitleFilter)
    );
  }

  get orderCityOptions(): OrderCityOption[] {
    const options = new Map<string, OrderCityOption>();
    for (const city of this.cities) {
      const key = city.slug.trim().toLowerCase();
      options.set(key, { value: city.slug, label: city.name, aliases: [key, city.name.trim().toLowerCase()] });
    }
    for (const order of this.orders) {
      const location = String(order.location || 'Unknown').trim();
      const normalized = location.toLowerCase();
      const knownCity = this.cities.find((city) =>
        city.slug.trim().toLowerCase() === normalized || city.name.trim().toLowerCase() === normalized
      );
      if (knownCity) {
        const option = options.get(knownCity.slug.trim().toLowerCase());
        if (option && !option.aliases.includes(normalized)) option.aliases.push(normalized);
      } else if (!options.has(normalized)) {
        options.set(normalized, { value: location, label: location, aliases: [normalized] });
      }
    }
    return [...options.values()].sort((first, second) => first.label.localeCompare(second.label));
  }

  get filteredOrders(): AdminOrder[] {
    const city = this.orderCityOptions.find((option) => option.value === this.orderCityFilter);
    const search = this.orderSearch.trim().toLowerCase();
    return this.orders.filter((order) => {
      const location = String(order.location || 'Unknown').trim().toLowerCase();
      const matchesCity = this.orderCityFilter === 'all' || !city || city.aliases.includes(location);
      const serviceText = [order.service, ...this.orderItems(order).flatMap((item) => [
        item.service, item.category, item.name, item.tier
      ])].filter(Boolean).join(' ').toLowerCase();
      const matchesSearch = !search || String(order.id).toLowerCase().includes(search) || serviceText.includes(search);
      return matchesCity && matchesSearch;
    });
  }

  readonly loginForm = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required]
  });

  readonly cityForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    slug: ['', Validators.required],
    description: [''],
    latitude: [0, [Validators.required, Validators.min(-90), Validators.max(90)]],
    longitude: [0, [Validators.required, Validators.min(-180), Validators.max(180)]],
    hero_image: [''],
    active: [true]
  });

  readonly serviceForm = this.fb.nonNullable.group({
    category: ['', Validators.required],
    name: ['', Validators.required],
    title: [''],
    tier: ['', Validators.required],
    location: ['all', Validators.required],
    price: [''],
    duration: [''],
    badge: [''],
    image: [''],
    included: [''],
    excluded: [''],
    description: [''],
    active: [true]
  });

  constructor() {
    this.cityForm.controls.name.valueChanges.subscribe((name) => {
      if (!this.slugEdited && !this.editingCityId) {
        this.cityForm.controls.slug.setValue(this.data.slugify(name), { emitEvent: false });
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.themeService.load();
    } catch (error) {
      this.themeMessage = error instanceof Error ? error.message : 'Unable to load the public website theme.';
    }

    try {
      this.cities = await this.data.getActiveCities();
    } catch (error) {
      console.error('Unable to preload city directory:', error);
    }
  }

  async signIn(): Promise<void> {
    if (this.loginForm.invalid) return;
    this.loading = true;
    this.message = '';
    try {
      const { username, password } = this.loginForm.getRawValue();
      const { data, error } = await this.data.supabase
        .from('admin')
        .select('id, user_name, password')
        .eq('user_name', username.trim())
        .limit(1)
        .single();
      if (error) throw new Error('Unable to verify admin credentials.');
      if (!data || data.password !== password) throw new Error('Invalid username or password.');
      this.authenticated = true;
      await this.loadDashboard();
    } catch (error) {
      this.message = error instanceof Error ? error.message : 'Sign in failed.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  async setSiteTheme(theme: 'purple' | 'green'): Promise<void> {
    if (this.savingTheme) return;

    const { username, password } = this.loginForm.getRawValue();
    if (!username.trim() || !password) {
      this.themeMessage = 'Please sign in again before changing the website theme.';
      return;
    }

    this.savingTheme = true;
    this.themeMessage = '';
    try {
      await this.themeService.setTheme(theme, username.trim(), password);
      this.themeMessage = `The public website is now using the ${theme} theme.`;
    } catch (error) {
      this.themeMessage = error instanceof Error ? error.message : 'Unable to update the public website theme.';
    } finally {
      this.savingTheme = false;
      this.changeDetector.detectChanges();
    }
  }

  toggleSiteTheme(): Promise<void> {
    return this.setSiteTheme(this.themeService.theme === 'green' ? 'purple' : 'green');
  }

  async setSeasonalTheme(theme: SeasonalTheme): Promise<void> {
    if (this.savingSeasonalTheme) return;

    const { username, password } = this.loginForm.getRawValue();
    if (!username.trim() || !password) {
      this.seasonalThemeMessage = 'Please sign in again before changing seasonal effects.';
      return;
    }

    this.savingSeasonalTheme = true;
    this.seasonalThemeMessage = '';
    try {
      await this.themeService.setSeasonalTheme(theme, username.trim(), password);
      this.seasonalThemeMenuOpen = false;
      this.seasonalThemeMessage = theme === 'none'
        ? 'Seasonal effects are now turned off.'
        : `${this.selectedSeasonalThemeLabel} effects are now enabled on the public website.`;
    } catch (error) {
      this.seasonalThemeMessage = error instanceof Error ? error.message : 'Unable to update seasonal effects.';
    } finally {
      this.savingSeasonalTheme = false;
      this.changeDetector.detectChanges();
    }
  }

  signOut(): void {
    this.authenticated = false;
    this.seasonalThemeMenuOpen = false;
    this.loginForm.reset();
  }

  async loadDashboard(): Promise<void> {
    try {
      const [citiesResult, servicesResult, ordersResult] = await Promise.all([
        this.data.supabase.from('cities').select('*').order('name', { ascending: true }),
        this.data.supabase.from('services').select('*').order('category', { ascending: true }),
        this.data.supabase.from('orders')
          .select('*, user:user_id(first_name, last_name, mobile)')
          .order('created_at', { ascending: false })
      ]);
      if (citiesResult.error) throw citiesResult.error;
      if (servicesResult.error) throw servicesResult.error;
      if (ordersResult.error) throw ordersResult.error;
      this.cities = (citiesResult.data || []) as City[];
      this.services = (servicesResult.data || []) as ServiceRow[];
      this.orders = (ordersResult.data || []) as AdminOrder[];
      if (this.serviceLocationFilter !== 'all' && !this.serviceLocationOptions.some((location) => location.value === this.serviceLocationFilter)) {
        this.serviceLocationFilter = 'all';
      }
      if (this.serviceTitleFilter !== 'all' && !this.serviceTitleOptions.includes(this.serviceTitleFilter)) {
        this.serviceTitleFilter = 'all';
      }
      this.activeCityCount = this.cities.filter((city) => city.active).length;
      this.data.clearCityCache();
      this.message = '';
    } catch (error) {
      this.message = error instanceof Error ? `Unable to load dashboard: ${error.message}` : 'Unable to load dashboard.';
    } finally {
      this.changeDetector.detectChanges();
    }
  }

  editCity(city: City): void {
    this.editingCityId = city.id;
    this.slugEdited = true;
    this.cityForm.setValue({
      name: city.name,
      slug: city.slug,
      description: city.description || '',
      latitude: Number(city.latitude),
      longitude: Number(city.longitude),
      hero_image: city.hero_image || '',
      active: city.active
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async saveCity(): Promise<void> {
    if (this.cityForm.invalid) {
      this.cityForm.markAllAsTouched();
      return;
    }
    const value = this.cityForm.getRawValue();
    const slug = this.data.slugify(value.slug);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      this.message = 'Enter a valid URL slug.';
      return;
    }
    this.saving = true;
    this.message = '';
    try {
      const payload = {
        name: value.name.trim(),
        slug,
        description: value.description.trim(),
        latitude: Number(value.latitude),
        longitude: Number(value.longitude),
        hero_image: value.hero_image.trim() || null,
        active: value.active,
        updated_at: new Date().toISOString()
      };
      const result = this.editingCityId
        ? await this.data.supabase.from('cities').update(payload).eq('id', this.editingCityId)
        : await this.data.supabase.from('cities').insert(payload);
      if (result.error) throw new Error(result.error.message);
      this.resetCityForm();
      await this.loadDashboard();
      this.message = `${payload.name} saved.`;
    } catch (error) {
      this.message = error instanceof Error ? `Unable to save city: ${error.message}` : 'Unable to save city.';
    } finally {
      this.saving = false;
      this.changeDetector.detectChanges();
    }
  }

  resetCityForm(): void {
    this.editingCityId = undefined;
    this.slugEdited = false;
    this.cityForm.reset({ name: '', slug: '', description: '', latitude: 0, longitude: 0, hero_image: '', active: true });
  }

  editService(service: ServiceRow): void {
    this.editingServiceId = service.id;
    this.serviceSaveMessage = '';
    this.serviceSaveError = false;
    this.serviceForm.setValue({
      category: service.category || '',
      name: service.name || '',
      title: service.title || '',
      tier: service.tier || '',
      location: service.location || 'all',
      price: service.price == null ? '' : String(service.price),
      duration: service.duration || '',
      badge: service.badge || '',
      image: service.image || '',
      included: Array.isArray(service.included) ? service.included.join('\n') : '',
      excluded: Array.isArray(service.excluded) ? service.excluded.join('\n') : '',
      description: service.description || '',
      active: service.active !== false
    });
  }

  copyService(service: ServiceRow): void {
    this.editService(service);
    this.editingServiceId = undefined;
    this.serviceForm.controls.location.setValue('');
    this.message = 'Service copied into the form. Choose a location and save to create a new service.';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async saveService(): Promise<void> {
    if (this.savingService) return;
    if (this.serviceForm.invalid) {
      this.serviceForm.markAllAsTouched();
      this.serviceSaveError = true;
      this.serviceSaveMessage = 'Complete the required category, service name, tier, and location fields.';
      this.changeDetector.detectChanges();
      return;
    }
    const value = this.serviceForm.getRawValue();
    const priceValue = String(value.price ?? '').trim();
    const price = priceValue === '' ? null : Number(priceValue);
    if (price !== null && (!Number.isInteger(price) || price < 0)) {
      this.serviceSaveError = true;
      this.serviceSaveMessage = 'Enter a whole-number service price of zero or more.';
      this.changeDetector.detectChanges();
      return;
    }
    this.savingService = true;
    this.message = '';
    this.serviceSaveMessage = 'Saving service…';
    this.serviceSaveError = false;
    try {
      const editingServiceId = this.editingServiceId;
      const payload = {
        category: value.category.trim(),
        name: value.name.trim(),
        title: value.title.trim() || value.name.trim(),
        tier: value.tier.trim(),
        location: value.location,
        price,
        duration: value.duration.trim() || '60 mins',
        badge: value.badge.trim(),
        image: value.image.trim(),
        included: this.lines(value.included),
        excluded: this.lines(value.excluded),
        description: value.description.trim(),
        details_summary: value.description.trim(),
        active: value.active
      };

      let savedService: ServiceRow;
      if (editingServiceId !== undefined) {
        const { data, error } = await this.data.supabase
          .from('services')
          .update(payload)
          .eq('id', editingServiceId)
          .abortSignal(AbortSignal.timeout(15000))
          .select('*')
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new Error('No matching service was updated. Check the service record and admin write permissions.');
        savedService = data as ServiceRow;
      } else {
        const { data, error } = await this.data.supabase
          .from('services')
          .insert(payload)
          .abortSignal(AbortSignal.timeout(15000))
          .select('*')
          .single();
        if (error) throw new Error(error.message);
        if (!data) throw new Error('The saved service was not returned by the database.');
        savedService = data as ServiceRow;
      }

      const existingIndex = this.services.findIndex((service) => service.id === savedService.id);
      this.services = existingIndex < 0
        ? [...this.services, savedService]
        : this.services.map((service, index) => index === existingIndex ? savedService : service);
      if (editingServiceId === undefined) {
        this.resetServiceForm();
      } else {
        this.editService(savedService);
      }
      this.serviceSaveMessage = editingServiceId === undefined ? 'Service added.' : 'Service updated.';
    } catch (error) {
      this.serviceSaveError = true;
      this.serviceSaveMessage = error instanceof Error ? `Unable to save service: ${error.message}` : 'Unable to save service.';
    } finally {
      this.savingService = false;
      this.changeDetector.detectChanges();
    }
  }

  async deleteService(id: number): Promise<void> {
    const { error } = await this.data.supabase.from('services').delete().eq('id', id);
    if (error) {
      this.message = `Unable to delete service: ${error.message}`;
      return;
    }
    await this.loadDashboard();
    this.message = 'Service deleted.';
  }

  resetServiceForm(): void {
    this.editingServiceId = undefined;
    this.serviceSaveMessage = '';
    this.serviceSaveError = false;
    this.serviceForm.reset({
      category: '', name: '', title: '', tier: '', location: 'all', price: '', duration: '',
      badge: '', image: '', included: '', excluded: '', description: '', active: true
    });
  }

  async toggleCity(city: City): Promise<void> {
    if (!city.id) return;
    const { error } = await this.data.supabase.from('cities').update({ active: !city.active }).eq('id', city.id);
    if (error) {
      this.message = `Unable to update city: ${error.message}`;
      return;
    }
    await this.loadDashboard();
  }

  async toggleOrder(order: AdminOrder): Promise<void> {
    const statusField = this.orderStatusField(order);
    const currentStatus = String(order[statusField] ?? this.orderStatus(order)).trim().toLowerCase();
    const nextStatus = currentStatus === 'done' || currentStatus === 'completed' ? 'pending' : 'done';
    this.message = '';

    try {
      const { data, error } = await this.data.supabase
        .from('orders')
        .update({ [statusField]: nextStatus })
        .eq('id', order.id)
        .select('id')
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No order was updated. Check the order record and admin write permissions.');

      order[statusField] = nextStatus;
      this.message = `Order #${order.id} marked ${nextStatus}.`;
    } catch (error) {
      this.message = error instanceof Error ? `Unable to update order: ${error.message}` : 'Unable to update order.';
    } finally {
      this.changeDetector.detectChanges();
    }
  }

  private orderStatusField(order: AdminOrder): OrderStatusField {
    const fields: OrderStatusField[] = ['status', 'order_status', 'status_text', 'state'];
    return fields.find((field) => order[field] !== null && order[field] !== undefined)
      ?? fields.find((field) => Object.prototype.hasOwnProperty.call(order, field))
      ?? 'status';
  }

  filterOrdersByCity(event: Event): void {
    if (event.target instanceof HTMLSelectElement) this.orderCityFilter = event.target.value;
  }

  filterOrdersBySearch(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.orderSearch = event.target.value;
  }

  filterServicesByLocation(event: Event): void {
    if (event.target instanceof HTMLSelectElement) this.serviceLocationFilter = event.target.value;
  }

  filterServicesByTitle(event: Event): void {
    if (event.target instanceof HTMLSelectElement) this.serviceTitleFilter = event.target.value;
  }

  orderStatus(order: AdminOrder): string {
    return String(order.status ?? order.order_status ?? order.status_text ?? order.state ?? 'pending').trim().toLowerCase();
  }

  orderServiceName(order: AdminOrder): string {
    const categories = this.orderServiceCategories(order);
    if (categories.length === 1) return categories[0];
    if (categories.length > 1) return `${categories.length} service types`;
    return order.service || 'Cleaning service';
  }

  orderServiceCategories(order: AdminOrder): string[] {
    return [...new Set(this.orderItems(order).map((item) => String(item.service || item.category || '').trim()).filter(Boolean))];
  }

  orderItems(order: AdminOrder): AdminOrderItem[] {
    const raw = order.cart_items ?? order.cartItems;
    if (Array.isArray(raw)) return raw.filter((item) => this.isOrderItem(item));
    if (typeof raw !== 'string' || !raw.trim()) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((item) => this.isOrderItem(item)) : [];
    } catch {
      return [];
    }
  }

  private isOrderItem(value: unknown): value is AdminOrderItem {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  orderCustomerName(order: AdminOrder): string {
    const name = [
      order.customer_name,
      order.customerName,
      order.name,
      order.user?.full_name,
      [order.user?.first_name, order.user?.last_name].filter(Boolean).join(' ').trim()
    ].find((value) => value?.trim());
    return name?.trim() || order.customer_phone || order.phone || order.userPhone || order.user?.mobile || 'Guest';
  }

  orderPhone(order: AdminOrder): string {
    return order.customer_phone || order.phone || order.userPhone || order.user?.mobile || '';
  }

  formatOrderDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  }

  formatOrderTotal(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—';
    const total = Number(value);
    return Number.isFinite(total) ? `₹${total.toLocaleString('en-IN')}` : '—';
  }

  orderTotalLabel(order: AdminOrder): string {
    if (!this.orderItems(order).some((item) => item.price === null || item.price === undefined)) {
      return this.formatOrderTotal(order.total);
    }
    const total = Number(order.total);
    return Number.isFinite(total) && total > 0
      ? `₹${total.toLocaleString('en-IN')} + quote`
      : 'Quote required';
  }

  formatOrderItemPrice(item: AdminOrderItem): string | null {
    if (item.price === null || item.price === undefined) {
      const quantity = Number(item.quantity);
      const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
      return `Custom quote × ${safeQuantity}`;
    }
    if (item.price === '') return null;
    const price = Number(item.price);
    if (!Number.isFinite(price)) return null;
    const quantity = Number(item.quantity);
    const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
    return `${safeQuantity} × ₹${price.toLocaleString('en-IN')} · ₹${(price * safeQuantity).toLocaleString('en-IN')}`;
  }

  private normalizeServiceLocation(value: string | null | undefined): string {
    const location = String(value || '').trim().toLowerCase();
    return location === 'all locations' ? 'all' : location;
  }

  serviceLocationLabel(value: string | null | undefined): string {
    const location = this.normalizeServiceLocation(value);
    if (!location || location === 'all') return 'All locations';
    const city = this.cities.find((item) => item.slug.trim().toLowerCase() === location);
    return city?.name || this.capitalize(location);
  }

  private capitalize(value: string): string {
    return value.replace(/\b\w/g, (character) => character.toUpperCase());
  }

  private lines(value: string): string[] {
    return value.split('\n').map((line) => line.trim()).filter(Boolean);
  }
}
