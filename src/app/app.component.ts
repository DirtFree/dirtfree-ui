import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, HostListener, NgZone, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { CartItem, City, OrderHistoryRow } from './models';
import { DataService } from './services/data.service';
import { CartService } from './services/cart.service';
import { AuthService } from './services/auth.service';
import { ThemeService, type SeasonalTheme } from './services/theme.service';

interface Snowflake {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  opacity: number;
  detailed: boolean;
  rotation: number;
  rotationSpeed: number;
}

interface FireworkSpark {
  angle: number;
  speed: number;
  hue: number;
  width: number;
}

interface FireworkBurst {
  x: number;
  y: number;
  cycle: number;
  duration: number;
  offset: number;
  hue: number;
  sparks: FireworkSpark[];
}

interface PowderCloud {
  x: number;
  y: number;
  radius: number;
  hue: number;
  phase: number;
}

interface PowderSpeck {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  hue: number;
  opacity: number;
  phase: number;
}

@Component({
  selector: 'df-root',
  standalone: true,
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements AfterViewInit, OnDestroy, OnInit {
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly ngZone = inject(NgZone);
  private readonly elementRef = inject(ElementRef);
  @ViewChild('seasonalCanvas', { static: true }) private seasonalCanvasRef!: ElementRef<HTMLCanvasElement>;
  readonly cart = inject(CartService);
  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private seasonalView: Window | null = null;
  private seasonalContext: CanvasRenderingContext2D | null = null;
  private seasonalObserver: MutationObserver | null = null;
  private reducedMotionQuery: MediaQueryList | null = null;
  private activeSeasonalTheme: SeasonalTheme = 'none';
  private seasonalAnimationFrame: number | null = null;
  private lastSeasonalFrame = 0;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private snowflakes: Snowflake[] = [];
  private fireworks: FireworkBurst[] = [];
  private powderClouds: PowderCloud[] = [];
  private powderSpecks: PowderSpeck[] = [];
  private prefersReducedMotion = false;
  private readonly seasonalResizeListener = (): void => this.resizeSeasonalCanvas();
  private readonly reducedMotionListener = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion = event.matches;
    this.restartSeasonalAnimation();
  };
  cities: City[] = [];
  isAdminRoute = false;
  isServiceRoute = false;
  isBookingRoute = false;
  selectedCity = '';
  backTarget: string[] = ['/'];
  backQuery: Record<string, string> | null = null;
  showBack = false;
  authPhone = '';
  authPassword = '';
  authFirstName = '';
  authLastName = '';
  userMenuOpen = false;
  historyOpen = false;
  historyLoading = false;
  historyError = '';
  historyOrders: OrderHistoryRow[] = [];
  cityMenuOpen = false;
  locationConfirmOpen = false;
  pendingCitySlug = '';

  get cartCount(): number {
    return this.cart.items.reduce((total, item) => total + item.quantity, 0);
  }

  get cityNames(): string {
    return this.cities.map((city) => city.name).join(', ');
  }

  get selectedCityName(): string {
    return this.cities.find((city) => city.slug === this.selectedCity)?.name || '';
  }

  get locationConfirmCityName(): string {
    return this.cities.find((city) => city.slug === this.cart.location)?.name || this.cart.location;
  }

  async ngOnInit(): Promise<void> {
    this.setBackTarget(this.router.url);
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.setBackTarget(event.urlAfterRedirects));

    void this.themeService.load().catch((error: unknown) => {
      console.error('Unable to load the public website theme:', error);
    });

    try {
      this.cities = await this.data.getActiveCities();
      this.selectedCity = this.cart.location;
    } catch (error) {
      console.error('City selector failed to load:', error);
    } finally {
      this.changeDetector.detectChanges();
    }
  }

  ngAfterViewInit(): void {
    const canvas = this.seasonalCanvasRef.nativeElement;
    const view = canvas.ownerDocument.defaultView;
    const context = canvas.getContext('2d', { alpha: true });

    if (!view) return;
    if (!context) {
      console.error('Seasonal effects could not start because the canvas context is unavailable.');
      return;
    }

    this.seasonalView = view;
    this.seasonalContext = context;
    this.reducedMotionQuery = view.matchMedia('(prefers-reduced-motion: reduce)');
    this.prefersReducedMotion = this.reducedMotionQuery.matches;
    this.ngZone.runOutsideAngular(() => {
      this.reducedMotionQuery?.addEventListener('change', this.reducedMotionListener);
      this.seasonalObserver = new view.MutationObserver(() => this.updateSeasonalTheme());
      this.seasonalObserver.observe(canvas.ownerDocument.documentElement, {
        attributes: true,
        attributeFilter: ['data-seasonal-theme']
      });
      view.addEventListener('resize', this.seasonalResizeListener, { passive: true });
    });
    this.resizeSeasonalCanvas();
    this.updateSeasonalTheme();
  }

  ngOnDestroy(): void {
    this.stopSeasonalAnimation();
    this.seasonalObserver?.disconnect();
    this.reducedMotionQuery?.removeEventListener('change', this.reducedMotionListener);
    this.seasonalView?.removeEventListener('resize', this.seasonalResizeListener);
  }

  submitAuth(): void {
    void this.auth.submitAuth(this.authPhone, this.authPassword, this.authFirstName, this.authLastName).finally(() => {
      this.ngZone.run(() => {
      this.authPhone = '';
      this.authPassword = '';
      this.authFirstName = '';
      this.authLastName = '';
        this.changeDetector.detectChanges();
      });
    });
  }

    toggleUserMenu(): void {
      this.userMenuOpen = !this.userMenuOpen;
    }

    async logout(): Promise<void> {
      await this.auth.logout();
      this.userMenuOpen = false;
    }

  showOrderHistory(): void {
    this.userMenuOpen = false;
    this.historyOpen = true;
    this.historyLoading = true;
    this.historyError = '';
    this.changeDetector.detectChanges();

    void this.auth.getOrderHistory().then(
      (orders) => {
        this.historyOrders = orders;
      },
      (error: unknown) => {
        this.historyError = error instanceof Error ? error.message : 'Unable to load order history.';
      }
    ).finally(() => {
      this.ngZone.run(() => {
        this.historyLoading = false;
        this.changeDetector.detectChanges();
      });
    });
  }

    orderItems(order: OrderHistoryRow): CartItem[] {
      const raw = order.cart_items ?? order.cartItems;
      if (Array.isArray(raw)) return raw;
      if (typeof raw !== 'string') return [];
      try {
        const parsed = JSON.parse(raw) as CartItem[];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    orderCount(order: OrderHistoryRow): number {
      return this.orderItems(order).reduce((count, item) => count + (Number(item.quantity) || 1), 0);
    }

    formatPhone(rawPhone: string): string {
      const normalized = String(rawPhone || '').replace(/\D/g, '');
      if (normalized.length === 10) return `+91 ${normalized}`;
      if (normalized.length === 11 && normalized.startsWith('0')) return `+91 ${normalized.slice(1)}`;
      if (normalized.length === 12 && normalized.startsWith('91')) return `+91 ${normalized.slice(2)}`;
      return rawPhone;
    }

  selectCity(slug: string): void {
    this.cityMenuOpen = false;
    this.selectedCity = slug;
    if (!slug) return;
    const currentLocation = this.cart.location;
    if (currentLocation && currentLocation !== slug && this.cart.items.length) {
      this.pendingCitySlug = slug;
      this.locationConfirmOpen = true;
      this.changeDetector.detectChanges();
      return;
    }

    this.cart.setLocation(slug);
  }

  toggleCityMenu(): void {
    this.cityMenuOpen = !this.cityMenuOpen;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.cityMenuOpen && !this.elementRef.nativeElement.querySelector('.app-city-picker')?.contains(event.target)) {
      this.cityMenuOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cityMenuOpen = false;
  }

  confirmLocationChange(): void {
    this.cart.clear();
    const slug = this.pendingCitySlug;
    this.locationConfirmOpen = false;
    this.pendingCitySlug = '';
    if (slug) {
      this.selectedCity = slug;
      this.cart.setLocation(slug);
    }
  }

  cancelLocationChange(): void {
    this.locationConfirmOpen = false;
    this.pendingCitySlug = '';
    this.selectedCity = this.cart.location;
  }

  private updateSeasonalTheme(): void {
    const storedTheme = this.seasonalCanvasRef.nativeElement.ownerDocument.documentElement
      .getAttribute('data-seasonal-theme');
    const nextTheme: SeasonalTheme = storedTheme === 'christmas' || storedTheme === 'diwali' || storedTheme === 'holi'
      ? storedTheme
      : 'none';

    if (nextTheme === this.activeSeasonalTheme) return;

    this.activeSeasonalTheme = nextTheme;
    this.seedSeasonalElements();
    this.restartSeasonalAnimation();
  }

  private resizeSeasonalCanvas(): void {
    const view = this.seasonalView;
    const context = this.seasonalContext;
    if (!view || !context) return;

    const canvas = this.seasonalCanvasRef.nativeElement;
    const pixelRatio = Math.min(view.devicePixelRatio || 1, 2);
    this.viewportWidth = view.innerWidth;
    this.viewportHeight = view.innerHeight;
    canvas.width = Math.round(this.viewportWidth * pixelRatio);
    canvas.height = Math.round(this.viewportHeight * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    this.seedSeasonalElements();
    this.restartSeasonalAnimation();
  }

  private seedSeasonalElements(): void {
    const area = this.viewportWidth * this.viewportHeight;
    const snowflakeCount = Math.min(120, Math.max(35, Math.round(area / 7200)));
    this.snowflakes = Array.from({ length: snowflakeCount }, () => {
      const size = .75 + Math.random() * 3.1;
      return {
        x: Math.random() * this.viewportWidth,
        y: Math.random() * this.viewportHeight,
        size,
        speed: .4 + Math.random() * 1.4,
        drift: (Math.random() - .5) * .8,
        phase: Math.random() * Math.PI * 2,
        opacity: .42 + Math.random() * .5,
        detailed: size > 1.8 && Math.random() < .72,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - .5) * .008
      };
    });

    const view = this.seasonalView;
    const hues = [43, 26, 345];
    this.fireworks = hues.map((hue, index) => {
      const duration = 3100;
      const cycle = 4500;
      const phaseOffset = [300, 1800, 3300][index] ?? 300;
      const offset = phaseOffset - (view?.performance.now() ?? 0);
      return {
        x: this.viewportWidth * ([.04, .96, .05][index] ?? .5),
        y: this.viewportHeight * ([.32, .58, .82][index] ?? .5),
        cycle,
        duration,
        offset,
        hue,
        sparks: Array.from({ length: 48 }, () => ({
          angle: Math.random() * Math.PI * 2,
          speed: .62 + Math.random() * .52,
          hue: hue + (Math.random() - .5) * 24,
          width: .7 + Math.random() * 1.2
        }))
      };
    });

    const powderHues = [337, 42, 185, 265, 118];
    this.powderClouds = powderHues.map((hue, index) => ({
      x: this.viewportWidth * ([.03, .97, .06, .94, .5][index] ?? .5),
      y: this.viewportHeight * ([.18, .24, .84, .82, .02][index] ?? .5),
      radius: Math.max(54, Math.min(this.viewportWidth, this.viewportHeight) * .16),
      hue,
      phase: Math.random() * Math.PI * 2
    }));

    const speckCount = Math.min(90, Math.max(38, Math.round(area / 12000)));
    this.powderSpecks = Array.from({ length: speckCount }, () => ({
      x: Math.random() * this.viewportWidth,
      y: Math.random() * this.viewportHeight,
      size: .7 + Math.random() * 2.1,
      speed: .12 + Math.random() * .45,
      drift: (Math.random() - .5) * .5,
      hue: powderHues[Math.floor(Math.random() * powderHues.length)] ?? 337,
      opacity: .18 + Math.random() * .38,
      phase: Math.random() * Math.PI * 2
    }));
  }

  private restartSeasonalAnimation(): void {
    const view = this.seasonalView;
    const context = this.seasonalContext;
    if (!view || !context) return;

    this.stopSeasonalAnimation();
    context.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
    this.lastSeasonalFrame = 0;
    if (this.activeSeasonalTheme === 'none') return;

    if (this.prefersReducedMotion) {
      this.renderSeasonalFrame(view.performance.now());
      return;
    }

    this.seasonalAnimationFrame = this.ngZone.runOutsideAngular(() =>
      view.requestAnimationFrame(this.renderSeasonalFrame)
    );
  }

  private stopSeasonalAnimation(): void {
    if (this.seasonalAnimationFrame !== null && this.seasonalView) {
      this.seasonalView.cancelAnimationFrame(this.seasonalAnimationFrame);
    }
    this.seasonalAnimationFrame = null;
  }

  private readonly renderSeasonalFrame = (timestamp: number): void => {
    const context = this.seasonalContext;
    const view = this.seasonalView;
    if (!context || !view || this.activeSeasonalTheme === 'none') return;

    if (this.activeSeasonalTheme === 'christmas' && this.lastSeasonalFrame &&
      timestamp - this.lastSeasonalFrame < 1000 / 30) {
      this.seasonalAnimationFrame = view.requestAnimationFrame(this.renderSeasonalFrame);
      return;
    }

    const delta = this.lastSeasonalFrame
      ? Math.min((timestamp - this.lastSeasonalFrame) / 16.67, 2.5)
      : 1;
    this.lastSeasonalFrame = timestamp;
    context.clearRect(0, 0, this.viewportWidth, this.viewportHeight);

    if (this.activeSeasonalTheme === 'christmas') this.drawSnowfall(context, timestamp, delta);
    if (this.activeSeasonalTheme === 'diwali') this.drawFireworks(context, timestamp);
    if (this.activeSeasonalTheme === 'holi') this.drawColorPowder(context, timestamp, delta);

    if (!this.prefersReducedMotion) {
      this.seasonalAnimationFrame = view.requestAnimationFrame(this.renderSeasonalFrame);
    }
  };

  private drawSnowfall(context: CanvasRenderingContext2D, timestamp: number, delta: number): void {
    context.save();
    for (const flake of this.snowflakes) {
      flake.phase += .008 * delta;
      flake.x += (flake.drift + Math.sin(flake.phase + timestamp * .00035) * .22) * delta;
      flake.y += flake.speed * delta;

      if (flake.y > this.viewportHeight + flake.size) {
        flake.y = -flake.size;
        flake.x = Math.random() * this.viewportWidth;
      }
      if (flake.x < -flake.size) flake.x = this.viewportWidth + flake.size;
      if (flake.x > this.viewportWidth + flake.size) flake.x = -flake.size;

      if (flake.detailed) {
        const armLength = flake.size * 2.7;
        flake.rotation += flake.rotationSpeed * delta;
        context.save();
        context.translate(flake.x, flake.y);
        context.rotate(flake.rotation);
        context.globalAlpha = flake.opacity;
        context.strokeStyle = 'rgba(109,147,168,.82)';
        context.lineWidth = Math.max(.55, flake.size * .2);
        context.lineCap = 'round';

        context.beginPath();
        for (let arm = 0; arm < 6; arm += 1) {
          context.rotate(Math.PI / 3);
          context.moveTo(0, 0);
          context.lineTo(0, -armLength);
          context.moveTo(0, -armLength * .52);
          context.lineTo(-armLength * .2, -armLength * .74);
          context.moveTo(0, -armLength * .52);
          context.lineTo(armLength * .2, -armLength * .74);
          context.moveTo(0, -armLength * .78);
          context.lineTo(-armLength * .13, -armLength * .94);
          context.moveTo(0, -armLength * .78);
          context.lineTo(armLength * .13, -armLength * .94);
        }
        context.stroke();
        context.restore();
        continue;
      }

      context.globalAlpha = flake.opacity;
      context.fillStyle = flake.size > 2 ? '#d9e8ef' : '#c8dce7';
      context.beginPath();
      context.ellipse(
        flake.x,
        flake.y,
        flake.size * .72,
        flake.size,
        Math.sin(flake.phase) * .2,
        0,
        Math.PI * 2
      );
      context.fill();
    }
    context.restore();
  }

  private drawFireworks(context: CanvasRenderingContext2D, timestamp: number): void {
    context.save();
    context.lineCap = 'round';

    for (const burst of this.fireworks) {
      const elapsed = ((timestamp + burst.offset) % burst.cycle + burst.cycle) % burst.cycle;
      if (elapsed >= burst.duration) continue;

      const progress = elapsed / burst.duration;
      const glow = Math.max(.2, Math.sin(progress * Math.PI) * .62);
      const radius = Math.max(50, Math.min(115, Math.min(this.viewportWidth, this.viewportHeight) * .15));
      const coreRadius = 3 + Math.sin(progress * Math.PI) * 5;
      context.globalAlpha = 1;
      const core = context.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, coreRadius * 4);
      core.addColorStop(0, `hsla(${burst.hue},100%,90%,${glow})`);
      core.addColorStop(1, `hsla(${burst.hue},100%,65%,0)`);
      context.fillStyle = core;
      context.beginPath();
      context.arc(burst.x, burst.y, coreRadius * 4, 0, Math.PI * 2);
      context.fill();

      for (const spark of burst.sparks) {
        const distance = radius * spark.speed * progress;
        const gravity = progress * progress * radius * .14;
        const x = burst.x + Math.cos(spark.angle) * distance;
        const y = burst.y + Math.sin(spark.angle) * distance + gravity;
        const tailLength = 6 + progress * 13;
        const alpha = .58 * Math.pow(1 - progress, 1.1);

        context.globalAlpha = alpha;
        context.strokeStyle = `hsl(${spark.hue},96%,72%)`;
        context.lineWidth = 1 + spark.width * (1 - progress * .4);
        context.shadowColor = `hsl(${spark.hue},100%,68%)`;
        context.shadowBlur = 7;
        context.beginPath();
        context.moveTo(x - Math.cos(spark.angle) * tailLength, y - Math.sin(spark.angle) * tailLength);
        context.lineTo(x, y);
        context.stroke();
      }
    }

    context.restore();
  }

  private drawColorPowder(context: CanvasRenderingContext2D, timestamp: number, delta: number): void {
    context.save();
    for (const cloud of this.powderClouds) {
      const driftX = Math.sin(timestamp * .00016 + cloud.phase) * 18;
      const driftY = Math.cos(timestamp * .00013 + cloud.phase) * 12;

      for (let lobe = 0; lobe < 4; lobe += 1) {
        const angle = cloud.phase + lobe * (Math.PI / 2);
        const x = cloud.x + driftX + Math.cos(angle) * cloud.radius * .22;
        const y = cloud.y + driftY + Math.sin(angle) * cloud.radius * .22;
        const radius = cloud.radius * (.58 + (lobe % 2) * .18);
        const powder = context.createRadialGradient(x, y, radius * .08, x, y, radius);
        powder.addColorStop(0, `hsla(${cloud.hue},82%,61%,.11)`);
        powder.addColorStop(.52, `hsla(${cloud.hue},86%,63%,.055)`);
        powder.addColorStop(1, `hsla(${cloud.hue},88%,60%,0)`);
        context.fillStyle = powder;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }

    for (const speck of this.powderSpecks) {
      speck.phase += .01 * delta;
      speck.x += (speck.drift + Math.sin(speck.phase + timestamp * .0002) * .16) * delta;
      speck.y -= speck.speed * delta;
      if (speck.y < -speck.size) {
        speck.y = this.viewportHeight + speck.size;
        speck.x = Math.random() * this.viewportWidth;
      }

      context.globalAlpha = speck.opacity;
      context.fillStyle = `hsl(${speck.hue},82%,60%)`;
      context.beginPath();
      context.arc(speck.x, speck.y, speck.size, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  private setBackTarget(url: string): void {
    const routeUrl = this.router.parseUrl(url);
    const path = routeUrl.root.children['primary']?.segments.map((segment) => segment.path).join('/') || '';
    this.isAdminRoute = path === 'admin';
    this.isServiceRoute = path === 'service';
    this.isBookingRoute = path === 'booking';
    this.showBack = path !== '';
    if (path === 'booking') {
      this.backTarget = ['/service'];
      this.backQuery = this.cart.location ? { location: this.cart.location } : null;
    } else {
      this.backTarget = ['/'];
      this.backQuery = null;
      const citySlug = path.startsWith('city/') ? path.slice('city/'.length) : null;
      const serviceLocation = routeUrl.queryParams['location'] as string | undefined;
      const location = citySlug || serviceLocation;
      if (location) {
        this.selectedCity = location;
        this.cart.setLocation(location);
      }
    }
  }
}
