import { Link, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AuthPage from './pages/AuthPage.jsx';
import CataloguePage from './pages/CataloguePage.jsx';
import ComparePage from './pages/ComparePage.jsx';
import HomePage from './pages/HomePage.jsx';
import ProductDetailPage from './pages/ProductDetailPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import TryOnPage from './pages/TryOnPage.jsx';
import WishlistPage from './pages/WishlistPage.jsx';
import AdminBrandsPage from './pages/admin/AdminBrandsPage.jsx';
import AdminCategoriesPage from './pages/admin/AdminCategoriesPage.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import AdminProductsPage from './pages/admin/AdminProductsPage.jsx';
import AdminSizeChartsPage from './pages/admin/AdminSizeChartsPage.jsx';

function NotFoundPage() {
  return (
    <div className="page py-20 text-center">
      <p className="eyebrow">Error 404</p>
      <h1 className="mt-2 text-3xl font-semibold">We could not find that page.</h1>
      <Link to="/" className="btn-primary mt-8">
        Back to home
      </Link>
    </div>
  );
}

/** Screens UI-01 to UI-10 and the navigation map of SDS Figure 7. */
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<AuthPage />} />
        <Route path="catalogue" element={<CataloguePage />} />
        <Route path="products/:id" element={<ProductDetailPage />} />
        <Route path="compare" element={<ComparePage />} />

        <Route element={<ProtectedRoute role="customer" />}>
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="try-on/:productId" element={<TryOnPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route
          path="admin"
          element={
            <ProtectedRoute role="admin">
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="brands" element={<AdminBrandsPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="size-charts" element={<AdminSizeChartsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
