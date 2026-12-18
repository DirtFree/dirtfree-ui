import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { DataService } from './data.service';

export type SiteTheme = 'purple' | 'green';
export type SeasonalTheme = 'none' | 'christmas' | 'diwali' | 'holi';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly data = inject(DataService);
  private readonly document = inject(DOCUMENT);
  private currentTheme: SiteTheme = 'purple';
  private currentSeasonalTheme: SeasonalTheme = 'none';
  private loadPromise: Promise<void> | null = null;
  loaded = false;

  constructor() {
    this.applyTheme();
    this.applySeasonalTheme();
  }

  get theme(): SiteTheme {
    return this.currentTheme;
  }

  get seasonalTheme(): SeasonalTheme {
    return this.currentSeasonalTheme;
  }

  load(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this.loadPersistedTheme().catch((error: unknown) => {
      this.loadPromise = null;
      throw error;
    });
    return this.loadPromise;
  }

  async setTheme(theme: SiteTheme, username: string, password: string): Promise<void> {
    const { data, error } = await this.data.supabase.rpc('set_site_theme', {
      p_username: username,
      p_password: password,
      p_theme: theme
    });

    if (error) throw new Error(`Unable to update the website theme: ${error.message}`);
    if (data !== theme) throw new Error('The website theme update was not confirmed.');

    this.currentTheme = theme;
    this.loaded = true;
    this.applyTheme();
  }

  async setSeasonalTheme(theme: SeasonalTheme, username: string, password: string): Promise<void> {
    const { data, error } = await this.data.supabase.rpc('set_seasonal_theme', {
      p_username: username,
      p_password: password,
      p_season: theme
    });

    if (error) throw new Error(`Unable to update seasonal effects: ${error.message}`);
    if (data !== theme) throw new Error('The seasonal effects update was not confirmed.');

    this.currentSeasonalTheme = theme;
    this.loaded = true;
    this.applySeasonalTheme();
  }

  private async loadPersistedTheme(): Promise<void> {
    const [themeResult, seasonalThemeResult] = await Promise.all([
      this.data.supabase
        .from('site_settings')
        .select('value')
        .eq('setting_key', 'site_theme')
        .maybeSingle(),
      this.data.supabase
        .from('site_settings')
        .select('value')
        .eq('setting_key', 'seasonal_theme')
        .maybeSingle()
    ]);

    if (themeResult.error) throw new Error(`Unable to load the website theme: ${themeResult.error.message}`);
    if (seasonalThemeResult.error) throw new Error(`Unable to load seasonal effects: ${seasonalThemeResult.error.message}`);

    const theme = themeResult.data?.value;
    if (theme !== null && theme !== undefined && theme !== 'purple' && theme !== 'green') {
      throw new Error(`Unsupported website theme: ${theme}`);
    }

    const seasonalTheme = seasonalThemeResult.data?.value;
    if (seasonalTheme !== null && seasonalTheme !== undefined &&
      seasonalTheme !== 'none' && seasonalTheme !== 'christmas' &&
      seasonalTheme !== 'diwali' && seasonalTheme !== 'holi') {
      throw new Error(`Unsupported seasonal effects: ${seasonalTheme}`);
    }

    this.currentTheme = theme === 'green' ? 'green' : 'purple';
    this.currentSeasonalTheme = seasonalTheme === 'christmas' || seasonalTheme === 'diwali' || seasonalTheme === 'holi'
      ? seasonalTheme
      : 'none';
    this.loaded = true;
    this.applyTheme();
    this.applySeasonalTheme();
  }

  private applyTheme(): void {
    this.document.documentElement.setAttribute('data-theme', this.currentTheme);
  }

  private applySeasonalTheme(): void {
    this.document.documentElement.setAttribute('data-seasonal-theme', this.currentSeasonalTheme);
  }
}
