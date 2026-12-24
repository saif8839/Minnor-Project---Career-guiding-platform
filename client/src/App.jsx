import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { ArrowLeft, Compass } from 'lucide-react';
import store from './store/store';
import Navbar from './components/Navbar';
import AuthBootstrap from './components/AuthBootstrap';
import Home from './pages/Home';
import SiteFooter from './components/SiteFooter';
import ProtectedRoute from './components/ProtectedRoute';
import Card from './components/ui/Card';
import { buttonClasses } from './utils/buttonClasses';
import { ENABLE_MENTORSHIP } from './utils/featureFlags';

/* Secondary routes are lazy-loaded so the initial Home page load only
   carries the shell, session bootstrap and Home itself. CareerGraph
   (/tree) stays separately lazy-loaded in pages/Tree.jsx. */
const Tree = lazy(() => import('./pages/Tree'));
const Summary = lazy(() => import('./pages/Summary'));
const Experts = lazy(() => import('./pages/Experts'));
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Account = lazy(() => import('./pages/Account'));

const routeFallback = (
  <p role="status" className="workspace-status">
    Loading page…
  </p>
);

export default function App() {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <AuthBootstrap>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-md focus:border focus:border-coral/50 focus:bg-surface-raised focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-text-primary"
          >
            Skip to main content
          </a>
          <Navbar />
          <main id="main-content" tabIndex={-1} className="min-h-screen">
            <Suspense fallback={routeFallback}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/tree" element={<Tree />} />
                <Route path="/summary" element={<Summary />} />
                <Route path="/summary/:id" element={<Summary />} />
                <Route path="/experts" element={ENABLE_MENTORSHIP ? <Experts /> : <Navigate to="/tree" replace />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/account" element={<Account />} />
                {/* Example protected route */}
                <Route
                  path="/upload"
                  element={
                    ENABLE_MENTORSHIP ? (
                      <ProtectedRoute requireRole="expert">
                        <Experts />
                      </ProtectedRoute>
                    ) : (
                      <Navigate to="/tree" replace />
                    )
                  }
                />
                {/* 404 fallback */}
                <Route
                  path="*"
                  element={
                    <div className="grid-bg flex min-h-screen items-center justify-center px-4 pb-16 pt-24">
                      <Card className="w-full max-w-md p-10 text-center">
                        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-crimson/30 bg-crimson/10 text-coral">
                          <Compass className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="font-display text-eyebrow font-semibold uppercase text-coral">
                          Error 404
                        </p>
                        <h1 className="mt-2 font-display text-h2 font-bold text-text-primary">
                          Page not found
                        </h1>
                        <p className="mt-3 text-body-sm text-text-secondary">
                          This path doesn&apos;t exist on our career map yet.
                        </p>
                        <Link
                          to="/"
                          className={buttonClasses({ variant: 'primary', size: 'md', className: 'mt-6' })}
                        >
                          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                          Back to Home
                        </Link>
                      </Card>
                    </div>
                  }
                />
              </Routes>
            </Suspense>
          </main>
          <SiteFooter />
        </AuthBootstrap>
      </BrowserRouter>
    </Provider>
  );
}
