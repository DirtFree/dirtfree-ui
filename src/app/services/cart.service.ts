import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CartItem } from '../models';

const CART_KEY = 'dirtfree_cart';
const LOCATION_KEY = 'dirtfree_location';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly itemsSubject = new BehaviorSubject<CartItem[]>(this.readCart());
  private readonly locationSubject = new BehaviorSubject<string>(this.location);
  readonly items$ = this.itemsSubject.asObservable();
  readonly location$ = this.locationSubject.asObservable();

  get items(): CartItem[] {
    return this.itemsSubject.value;
  }

  get location(): string {
    return localStorage.getItem(LOCATION_KEY) || sessionStorage.getItem('dirtfree-location') || '';
  }

  get total(): number {
    return this.items.reduce((sum, item) => sum + (Number(item.price) || 0) * item.quantity, 0);
  }

  setLocation(location: string): void {
    localStorage.setItem(LOCATION_KEY, location);
    sessionStorage.setItem('dirtfree-location', location);
    this.locationSubject.next(location);
  }

  add(item: Omit<CartItem, 'key' | 'quantity'>): void {
    if (this.location && this.location !== item.location && this.items.length) this.clear();
    this.setLocation(item.location);
    const key = `${item.location}||${item.category}||${item.tier}`;
    const existing = this.items.find((entry) => entry.key === key);
    const updated = existing
      ? this.items.map((entry) => entry.key === key ? { ...entry, quantity: entry.quantity + 1 } : entry)
      : [...this.items, { ...item, key, quantity: 1 }];
    this.save(updated);
  }

  remove(key: string): void {
    this.save(this.items.filter((item) => item.key !== key));
  }

  increment(key: string): void {
    this.save(this.items.map((item) => item.key === key ? { ...item, quantity: item.quantity + 1 } : item));
  }

  decrement(key: string): void {
    const item = this.items.find((entry) => entry.key === key);
    if (!item) return;
    if (item.quantity <= 1) {
      this.remove(key);
      return;
    }
    this.save(this.items.map((entry) => entry.key === key ? { ...entry, quantity: entry.quantity - 1 } : entry));
  }

  clear(): void {
    this.save([]);
  }

  private readCart(): CartItem[] {
    try {
      const saved = localStorage.getItem(CART_KEY);
      if (!saved) return [];
      const location = localStorage.getItem(LOCATION_KEY) || sessionStorage.getItem('dirtfree-location') || '';
      const items = JSON.parse(saved) as Array<Partial<CartItem> & { id?: number; service?: string }>;
      return items.map((item, index) => {
        const category = item.category || item.service || item.name || 'Cleaning service';
        const tier = item.tier || item.name || category;
        return {
          key: item.key || String(item.id || `${category}-${tier}-${index}`),
          location: item.location || location,
          category,
          name: item.name || item.service || category,
          tier,
          price: item.price ?? null,
          quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1
        };
      });
    } catch (error) {
      console.error('Unable to read saved cart:', error);
      return [];
    }
  }

  private save(items: CartItem[]): void {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    this.itemsSubject.next(items);
  }
}
