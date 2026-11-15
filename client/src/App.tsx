import { Route, Routes } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { GuestOnly, RequireAuth } from './components/RequireAuth';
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

/** All routes. Providers (router, React Query) are added in main.tsx so tests can supply their own. */
export function App() {
  return (
    <Routes>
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
  );
}
