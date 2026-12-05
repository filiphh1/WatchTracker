import { Route, Routes, useLocation, type Location } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { GuestOnly, RequireAuth } from './components/RequireAuth';
import { TitleSheet } from './components/TitleSheet';
import { ToastProvider } from './components/Toast';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { HomePage } from './pages/HomePage';
import { ListPage } from './pages/ListPage';
import { NotFoundPage } from './pages/Placeholders';
import { ProfilePage } from './pages/ProfilePage';
import { TitlePage } from './pages/TitlePage';

/** Navigation state that opens a title as a sheet over the page it was opened from. */
export interface SheetState {
  background: Location;
}

/**
 * All routes. Providers (router, React Query) are added in main.tsx so tests can supply their own.
 * A title opened from the Shows / Movies lists carries `state.background`: the list keeps rendering
 * underneath and the title appears in a sheet on top ("modal route"). Opened any other way (search,
 * a link, a reload without state) it is a normal full-screen page.
 */
export function App() {
  const location = useLocation();
  const background = (location.state as SheetState | null)?.background;

  return (
    <ToastProvider>
      <Routes location={background ?? location}>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        {/* Opened from e-mail links: work whether or not someone is logged in. */}
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="/shows/*" element={<ListPage key="tv" mediaType="tv" />} />
            <Route path="/movies/*" element={<ListPage key="movie" mediaType="movie" />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/title/:mediaType/:tmdbId" element={<TitlePage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      {background && (
        <Routes>
          <Route element={<RequireAuth />}>
            <Route path="/title/:mediaType/:tmdbId" element={<TitleSheet />} />
          </Route>
        </Routes>
      )}
    </ToastProvider>
  );
}
