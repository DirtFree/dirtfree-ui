# DirtFree

DirtFree is a single-page Angular application for discovering local cleaning services, managing a cart, placing bookings, and administering cities, services, and orders.

## Requirements

- Node.js 22.22.3+, 24.15.0+, or 26+
- npm

## Development

```sh
npm install
npm start
```

The Angular development server serves the application at `http://localhost:4200`.

## Production build

```sh
npm run build
```

Production files are written to `dist/browser`. The Vercel configuration uses that folder and rewrites app routes to the Angular entry point.

## Routes

- `/` — home and city selection
- `/city/:slug` — dynamic city page, services, and map
- `/service` — service tiers and cart actions
- `/booking` — booking details and order submission
- `/admin` — admin sign-in and management

Older `.html` city, service, and booking URLs redirect into Angular routes.

## Supabase

The application uses the existing DirtFree Supabase project. Run the SQL setup scripts in `supabase/` as needed, including `cities-setup.sql` to enable dynamic city management. Run `site-theme-setup.sql` to enable admin-controlled color themes and seasonal effects. If the `cities` table is not present, the public city picker temporarily falls back to the existing five cities.
