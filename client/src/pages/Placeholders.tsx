// Temporary pages; each is replaced by its real feature in a later stage.
export function HomePage() {
  return (
    <div className="page">
      <h1>Home</h1>
      <p className="muted">Search and recommendations arrive in the next stages.</p>
    </div>
  );
}

export function ShowsPage() {
  return (
    <div className="page">
      <h1>Shows</h1>
      <p className="muted">Your shows will appear here.</p>
    </div>
  );
}

export function MoviesPage() {
  return (
    <div className="page">
      <h1>Movies</h1>
      <p className="muted">Your movies will appear here.</p>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="page">
      <h1>Page not found</h1>
      <a href="/">Go home</a>
    </div>
  );
}
