export interface City {
  id?: number;
  name: string;
  slug: string;
  description: string | null;
  latitude: number;
  longitude: number;
  hero_image: string | null;
  active: boolean;
}

export interface ServiceRow {
  id?: number;
  location: string;
  category: string;
  name: string;
  title: string | null;
  tier: string;
  price: number | null;
  duration: string | null;
  image: string | null;
  description: string | null;
  details_summary: string | null;
  included: string[] | null;
  excluded: string[] | null;
  badge: string | null;
  rating?: number | null;
  reviews?: string | null;
  active: boolean;
}

export interface CartItem {
  key: string;
  location: string;
  category: string;
  name: string;
  tier: string;
  price: number | null;
  quantity: number;
}

export interface DirtFreeUser {
  id: number;
  first_name?: string;
  last_name?: string;
  mobile: string;
  displayName?: string;
}

export interface OrderHistoryRow {
  id: number | string;
  location: string;
  date: string;
  slot: string;
  total: number;
  cart_items?: string | CartItem[];
  cartItems?: CartItem[];
  created_at?: string;
  createdAt?: string;
}
