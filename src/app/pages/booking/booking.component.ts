import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { DataService } from '../../services/data.service';
import { AuthService } from '../../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './booking.component.html',
  styleUrl: './booking.component.css'
})
export class BookingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly data = inject(DataService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly cart = inject(CartService);
  cityName = '';
  saving = false;
  message = '';
  isError = false;
  private cityLookupId = 0;
  minDate = new Date().toISOString().slice(0, 10);
  get hasCustomQuote(): boolean {
    return this.cart.items.some((item) => item.price === null);
  }

  slotOptions = [
    { value: 'Morning (9 AM - 12 PM)', label: 'Morning (9 AM - 12 PM)', startHour: 9, disabled: false },
    { value: 'Afternoon (1 PM - 4 PM)', label: 'Afternoon (1 PM - 4 PM)', startHour: 13, disabled: false },
    { value: 'Evening (5 PM - 8 PM)', label: 'Evening (5 PM - 8 PM)', startHour: 17, disabled: false }
  ];
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    phone: ['', [Validators.required, Validators.pattern(/^[0-9]{10}$/)]],
    email: ['', [Validators.required, Validators.email]],
    address: ['', Validators.required],
    date: ['', Validators.required],
    slot: ['', Validators.required]
  });

  ngOnInit(): void {
    this.minDate = this.localDate();
    this.form.patchValue({ date: this.minDate });
    this.updateAvailableSlots();
    this.destroyRef.onDestroy(() => this.cityLookupId++);
    this.cart.location$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((location) => void this.updateBookingLocation(location));
  }

  private async updateBookingLocation(location: string): Promise<void> {
    const lookupId = ++this.cityLookupId;
    this.cityName = location;
    if (!location) {
      this.cityName = '';
      this.changeDetector.detectChanges();
      return;
    }

    try {
      const city = await this.data.getCity(location);
      if (lookupId === this.cityLookupId) this.cityName = city?.name || location;
    } catch (error) {
      if (lookupId !== this.cityLookupId) return;
      this.message = error instanceof Error ? error.message : 'Unable to load booking location.';
      this.isError = true;
    } finally {
      if (lookupId === this.cityLookupId) this.changeDetector.detectChanges();
    }
  }

  async placeOrder(): Promise<void> {
    if (!this.auth.currentUser) {
      this.auth.openAuth('signin', () => void this.placeOrder());
      return;
    }
    if (this.form.invalid || !this.cart.items.length || !this.cart.location) {
      this.form.markAllAsTouched();
      this.message = !this.cart.items.length
        ? 'Your cart is empty.'
        : !this.cart.location
          ? 'Please select a city before placing your booking.'
          : 'Please complete all required fields correctly.';
      this.isError = true;
      return;
    }
    if (!this.validateAvailability()) return;
    this.saving = true;
    this.message = '';
    try {
      const value = this.form.getRawValue();
      const orderId = `DF-${Date.now()}`;
      const bookingTimestamp = new Date().toISOString();
      const totalText = this.hasCustomQuote
        ? (this.cart.total ? `₹${this.cart.total} + quote` : 'Quote required')
        : `₹${this.cart.total}`;
      const cartItemsText = this.cart.items
        .map((item) => `${item.tier} × ${item.quantity} - ${item.price === null ? 'Custom quote' : '₹' + item.price}`)
        .join(', ');
      const { error } = await this.data.supabase.from('orders').insert({
        user_id: this.auth.currentUser.id,
        service: this.cart.items.map((item) => `${item.name} (${item.tier})`).join(', '),
        location: this.cart.location,
        date: value.date,
        slot: value.slot,
        total: this.cart.total,
        cart_items: JSON.stringify(this.cart.items),
        customer_name: value.name.trim(),
        customer_phone: value.phone.trim(),
        address: value.address.trim(),
        created_at: new Date().toISOString()
      });
      if (error) throw new Error(`Unable to place order: ${error.message}`);

      const params = new URLSearchParams();
      params.append('orderId', orderId);
      params.append('bookingTimestamp', bookingTimestamp);
      params.append('name', value.name.trim());
      params.append('phone', value.phone.trim());
      params.append('address', value.address.trim());
      params.append('date', value.date);
      params.append('slot', value.slot);
      params.append('location', this.cart.location);
      params.append('total', String(this.cart.total));
      params.append('cartItems', cartItemsText);

      void fetch('https://script.google.com/macros/s/AKfycbz0k4TK7-9LwCLrGzjfBVAnatvTqDL2MKGjLcvHlZyiWPRHMPzxtMq2yNyXdP6emCAC/exec', {
        method: 'POST',
        mode: 'no-cors',
        body: params
      }).catch((error) => console.error('Unable to send booking to the sheet:', error));

      const locationNumbers: Record<string, string> = {
        ahmedabad: '917828597277',
        betul: '919691998370',
        chennai: '917470625893',
        ghaziabad: '917303489008',
        indore: '917828597277'
      };
      const message = `*New DirtFree Booking*\n\n*Order ID:* ${orderId}\n*Location:* ${this.cart.location}\n*Name:* ${value.name.trim()}\n*Phone:* +91 ${value.phone.trim()}\n*Address:* ${value.address.trim()}\n*Date:* ${value.date}\n*Time Slot:* ${value.slot}\n\n*Cart Items:*\n${params.get('cartItems')}\n*Total:* ${totalText}`;
      window.open(`https://wa.me/${locationNumbers[this.cart.location] || '917828597277'}?text=${encodeURIComponent(message)}`, '_blank');

      this.cart.clear();
      this.isError = false;
      this.form.reset();
      window.alert('Order placed successfully! Check your WhatsApp for confirmation.');
      void this.router.navigate(['/']);
    } catch (error) {
      this.message = error instanceof Error ? error.message : 'Unable to place order.';
      this.isError = true;
    } finally {
      this.saving = false;
      this.changeDetector.detectChanges();
    }
  }

  dateChanged(): void {
    this.updateAvailableSlots();
  }

  private updateAvailableSlots(): void {
    const today = this.localDate();
    this.minDate = today;
    const date = this.form.get('date')?.value || today;
    if (date < today) this.form.patchValue({ date: today });
    const isToday = (this.form.get('date')?.value || today) === today;
    const now = new Date();
    this.slotOptions = this.slotOptions.map((option) => {
      const disabled = isToday && now.getHours() >= option.startHour;
      return {
        ...option,
        disabled,
        label: disabled ? `${option.value} - unavailable today` : option.value
      };
    });
    if (this.slotOptions.find((option) => option.value === this.form.get('slot')?.value)?.disabled) {
      this.form.patchValue({ slot: '' });
    }
  }

  private validateAvailability(): boolean {
    const date = this.form.get('date')?.value || '';
    const selected = this.slotOptions.find((option) => option.value === this.form.get('slot')?.value);
    if (date < this.localDate()) {
      this.message = 'Please choose today or a future date.';
      this.isError = true;
      return false;
    }
    if (!selected || selected.disabled) {
      this.message = 'Please choose an available time slot.';
      this.isError = true;
      return false;
    }
    return true;
  }

  private localDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
