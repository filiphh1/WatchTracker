// The parts of TMDB's JSON replies that WatchTracker uses (TMDB returns more).

export interface TmdbPaged<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

export interface TmdbSearchItem {
  id: number;
  media_type?: 'movie' | 'tv' | 'person' | string;
  title?: string; // movies
  name?: string; // shows
  poster_path?: string | null;
  release_date?: string; // movies
  first_air_date?: string; // shows
  overview?: string;
  genre_ids?: number[];
  original_language?: string;
  vote_average?: number;
  popularity?: number;
}

export interface TmdbVideo {
  key: string;
  site: string;
  type: string;
  official?: boolean;
  iso_639_1?: string | null;
  published_at?: string;
}

interface TmdbTitleBase {
  id: number;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  genres?: { id: number; name: string }[];
  original_language?: string;
  videos?: { results: TmdbVideo[] };
}

export interface TmdbMovie extends TmdbTitleBase {
  title: string;
  release_date?: string;
  runtime?: number | null;
  status?: string;
  belongs_to_collection?: { id: number; name: string } | null;
}

export interface TmdbEpisodeRef {
  air_date?: string | null;
  season_number: number;
  episode_number: number;
  name?: string;
}

export interface TmdbTv extends TmdbTitleBase {
  name: string;
  first_air_date?: string;
  status?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  episode_run_time?: number[];
  next_episode_to_air?: TmdbEpisodeRef | null;
  last_episode_to_air?: TmdbEpisodeRef | null;
  seasons?: { season_number: number; name?: string; episode_count?: number; air_date?: string | null }[];
}

export interface TmdbSeason {
  season_number: number;
  name?: string;
  episodes: {
    episode_number: number;
    season_number: number;
    name?: string;
    air_date?: string | null;
    runtime?: number | null;
    overview?: string;
  }[];
}

export interface TmdbCollection {
  id: number;
  name: string;
  parts: { id: number; title?: string; poster_path?: string | null; release_date?: string }[];
}
