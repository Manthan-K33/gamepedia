export interface Platform {
  id: number;
  name: string;
  slug: string;
  color: string;
}

export interface Price {
  id: string;
  platform_id: number;
  price: number | null;
  regular_price: number | null;
  currency: string;
  store_url: string | null;
  product_url?: string | null;
  on_sale: boolean;
  updated_at?: string | null;
  platforms: Platform | null;
}

export interface Screenshot {
  thumb: string;
  full: string;
}

export interface GameVideo {
  name: string;
  poster: string;
  hls?: string;
  dash?: string;
  /** Official YouTube video id, used when no HLS stream is available. */
  youtube?: string;
}

export interface GameRequirements {
  minimum: string;
  recommended: string | null;
}

export interface DescriptionSection {
  heading: string;
  body: string;
}

export interface GameWiki {
  title: string;
  description: string | null;
  url: string;
  extract: string;
  gameplay?: string | null;
}

/**
 * The fields every list view needs. `/api/catalog` returns this shape so the
 * browser does not download wiki text, screenshots and trailers for every game
 * before it can render the homepage.
 */
export interface GameSummary {
  id: string;
  slug: string;
  title: string;
  short_description: string | null;
  developer: string | null;
  publisher: string | null;
  release_date: string | null;
  genres: string[];
  tags: string[];
  hero_image: string | null;
  box_image: string | null;
  rating: number | null;
  price_display: string | null;
  featured: boolean;
  series: string | null;
  metacritic_score: number | null;
  steam_reviews_label: string | null;
  main_story_hours: number | null;
  completionist_hours: number | null;
  game_prices: Price[];
}

/** The full wiki entry, fetched from `/api/game/<slug>` on a game page. */
export interface Game extends GameSummary {
  about: string | null;
  features: string[];
  platforms_released: string[] | null;
  game_modes: string[] | null;
  esrb_rating: string | null;
  engine: string | null;
  player_count: string | null;
  awards: string[] | null;
  trivia: string[] | null;
  steam_app_id: number | null;
  screenshots: Screenshot[] | null;
  videos: GameVideo[] | null;
  requirements: GameRequirements | null;
  languages: string[] | null;
  description_sections: DescriptionSection[] | null;
  wiki: GameWiki | null;
  recommendations: number | null;
  achievements: number | null;
  price_history: PriceHistoryPoint[];
}

export interface PriceHistoryPoint {
  platform_id: number;
  price: number | null;
  regular_price: number | null;
  on_sale: boolean;
  currency: string;
  recorded_at: string;
  platforms: Platform | null;
}

export interface Filters {
  search: string;
  genres: string[];
  tags: string[];
  platforms: number[];
  maxPrice: number | null;
  onSaleOnly: boolean;
  freeOnly: boolean;
  sort: SortKey;
}

export type SortKey =
  | 'relevance'
  | 'rating-desc'
  | 'release-desc'
  | 'release-asc'
  | 'price-asc'
  | 'price-desc'
  | 'title-asc';
