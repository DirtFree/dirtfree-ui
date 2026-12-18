import { Routes } from '@angular/router';
import { AdminComponent } from './pages/admin/admin.component';
import { BookingComponent } from './pages/booking/booking.component';
import { CityComponent } from './pages/city/city.component';
import { HomeComponent } from './pages/home/home.component';
import { LegacyCityRedirectComponent } from './pages/legacy-city-redirect/legacy-city-redirect.component';
import { ServiceComponent } from './pages/service/service.component';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'DirtFree | Spotless Homes. Stress-Free Living.' },
  { path: 'city/:slug', component: CityComponent },
  { path: 'service', component: ServiceComponent, title: 'Browse Services | DirtFree' },
  { path: 'booking', component: BookingComponent, title: 'Complete Your Booking | DirtFree' },
  { path: 'admin', component: AdminComponent, title: 'DirtFree Admin Dashboard' },
  { path: 'admin.html', redirectTo: 'admin', pathMatch: 'full' },
  { path: 'service.html', redirectTo: 'service', pathMatch: 'full' },
  { path: 'booking.html', redirectTo: 'booking', pathMatch: 'full' },
  { path: 'city.html', component: LegacyCityRedirectComponent },
  { path: 'ahmedabad.html', redirectTo: 'city/ahmedabad', pathMatch: 'full' },
  { path: 'betul.html', redirectTo: 'city/betul', pathMatch: 'full' },
  { path: 'chennai.html', redirectTo: 'city/chennai', pathMatch: 'full' },
  { path: 'ghaziabad.html', redirectTo: 'city/ghaziabad', pathMatch: 'full' },
  { path: 'indore.html', redirectTo: 'city/indore', pathMatch: 'full' },
  { path: '**', redirectTo: '' }
];
