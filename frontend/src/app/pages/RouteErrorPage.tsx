import { Link } from 'react-router';

// Shown when a route throws while rendering, so one broken screen does not
// blank the whole app.
export function RouteErrorPage() {
  return (
    <main>
      <h1>Something went wrong</h1>
      <p>An unexpected error occurred. Please try again.</p>
      <Link to="/">Go to the home page</Link>
    </main>
  );
}
