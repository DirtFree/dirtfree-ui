import { Injectable, NgZone, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { DataService } from './data.service';
import { DirtFreeUser, OrderHistoryRow } from '../models';

const AUTH_KEY = 'dirtfree_auth_state';
const ORDER_HISTORY_KEY = 'dirtfree_order_history';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly data = inject(DataService);
  private readonly ngZone = inject(NgZone);
  private readonly userSubject = new BehaviorSubject<DirtFreeUser | null>(this.readUser());
  readonly user$ = this.userSubject.asObservable();
  private pendingAction: (() => void) | null = null;

  authOpen = false;
  authMode: 'signin' | 'signup' = 'signin';
  authBusy = false;
  authMessage = '';

  get currentUser(): DirtFreeUser | null {
    return this.userSubject.value;
  }

  openAuth(mode: 'signin' | 'signup' = 'signin', pendingAction?: () => void): void {
    if (pendingAction) this.pendingAction = pendingAction;
    this.authMode = mode;
    this.authMessage = '';
    this.authOpen = true;
  }

  closeAuth(): void {
    this.authOpen = false;
  }

  setMode(mode: 'signin' | 'signup'): void {
    this.authMode = mode;
    this.authMessage = '';
  }

  queueAfterAuth(action: () => void): void {
    this.pendingAction = action;
  }

  async submitAuth(phone: string, password: string, firstName = '', lastName = ''): Promise<void> {
    this.authBusy = true;
    this.authMessage = '';
    try {
      const normalizedPhone = phone.trim();
      const result = this.authMode === 'signup'
        ? await this.register(normalizedPhone, password.trim(), firstName.trim(), lastName.trim())
        : await this.login(normalizedPhone, password.trim());

      if (!result.success) {
        this.authMessage = result.message;
        return;
      }

      this.ngZone.run(() => {
        this.authMessage = this.authMode === 'signup' ? 'Account created successfully.' : 'Signed in successfully.';
      });
      await new Promise<void>((resolve) => setTimeout(resolve, 350));
      const action = this.pendingAction;
      this.pendingAction = null;
      this.ngZone.run(() => {
        this.closeAuth();
        action?.();
      });
    } finally {
      this.authBusy = false;
    }
  }

  async logout(): Promise<void> {
    localStorage.removeItem(AUTH_KEY);
    this.userSubject.next(null);
  }

  async getOrderHistory(): Promise<OrderHistoryRow[]> {
    const user = this.currentUser;
    if (!user) return [];

    const { data, error } = await this.data.supabase
      .from('orders')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!error) return (data || []) as OrderHistoryRow[];

    try {
      const history = JSON.parse(localStorage.getItem(ORDER_HISTORY_KEY) || '[]') as Array<OrderHistoryRow & { userPhone?: string }>;
      return history.filter((order) => order.userPhone === user.mobile);
    } catch {
      return [];
    }
  }

  private async register(phone: string, password: string, firstName: string, lastName: string): Promise<{ success: boolean; message: string }> {
    const { data: existing, error: existingError } = await this.data.supabase
      .from('user')
      .select('id')
      .eq('mobile', phone)
      .maybeSingle();

    if (existingError) return { success: false, message: existingError.message };
    if (existing) return { success: false, message: 'This mobile number is already registered.' };

    const { data, error } = await this.data.supabase
      .from('user')
      .insert([{ first_name: firstName, last_name: lastName, mobile: phone, password, created_at: new Date().toISOString() }])
      .select()
      .single();

    if (error || !data) return { success: false, message: error?.message || 'Unable to create account.' };
    this.setUser(data as DirtFreeUser);
    return { success: true, message: '' };
  }

  private async login(phone: string, password: string): Promise<{ success: boolean; message: string }> {
    const { data, error } = await this.data.supabase
      .from('user')
      .select('*')
      .eq('mobile', phone)
      .eq('password', password)
      .maybeSingle();

    if (error || !data) return { success: false, message: 'Invalid mobile number or password.' };
    this.setUser(data as DirtFreeUser);
    return { success: true, message: '' };
  }

  private setUser(user: DirtFreeUser): void {
    const mapped: DirtFreeUser = {
      id: user.id,
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      mobile: user.mobile,
      displayName: [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || 'Customer'
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(mapped));
    this.userSubject.next(mapped);
  }

  private readUser(): DirtFreeUser | null {
    try {
      const saved = localStorage.getItem(AUTH_KEY);
      return saved ? JSON.parse(saved) as DirtFreeUser : null;
    } catch {
      return null;
    }
  }
}
