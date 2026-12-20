import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Provider } from 'react-redux';
import store from './store/store';
import Navbar from './components/Navbar';
import AuthBootstrap from './components/AuthBootstrap';
import Home from './pages/Home';
import Tree from './pages/Tree';
import Summary from './pages/Summary';
import Experts from './pages/Experts';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <AuthBootstrap>
          <Navbar />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/tree" element={<Tree />} />
            <Route path="/summary" element={<Summary />} />
            <Route path="/experts" element={<Experts />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            {/* Example protected route */}
            <Route
              path="/upload"
              element={
                <ProtectedRoute requireRole="expert">
                  <Experts />
                </ProtectedRoute>
              }
            />
            {/* 404 fallback */}
            <Route
              path="*"
              element={
                <div className="min-h-screen flex items-center justify-center">
                  <div className="card p-12 text-center max-w-md">
                    <div className="font-mono text-6xl font-bold text-cyan-400 mb-4">404</div>
                    <h2 className="text-white font-bold text-xl mb-2">Page Not Found</h2>
                    <p className="text-slate-400 text-sm mb-6">
                      This path doesn't exist on our career map yet.
                    </p>
                    <a href="/" className="btn-cyan inline-flex">← Back to Home</a>
                  </div>
                </div>
              }
            />
          </Routes>
        </AuthBootstrap>
      </BrowserRouter>
    </Provider>
  );
}
