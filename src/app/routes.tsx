import { createHashRouter } from "react-router-dom";

import { Root } from "./pages/Root";
import { WelcomePage } from "./pages/WelcomePage";
import { CatalogPage } from "./pages/CatalogPage";
import { ProductPage } from "./pages/ProductPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ConfirmAccountPage } from "./pages/ConfirmAccountPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { ProfilePage } from "./pages/ProfilePage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { AdminDashboard } from "./pages/AdminDashboard";
import { AdminProductDetail } from "./pages/AdminProductDetail";
import { AdminOrders } from "./pages/AdminOrders";
import { AdminCreateProduct } from "./pages/AdminCreateProduct";
import { NotFound } from "./pages/NotFound";
import { RequireAdmin } from "./auth/RequireAdmin";

export const router = createHashRouter([
{
    path: "/",
    element: <Root />,
    children: [
    { index: true, element: <CatalogPage /> },
    { path: "bienvenida", element: <WelcomePage /> },
    { path: "catalogo", element: <CatalogPage /> },
    { path: "producto/:id", element: <ProductPage /> },
    { path: "checkout", element: <CheckoutPage /> },
    { path: "login", element: <LoginPage /> },
    { path: "registro", element: <RegisterPage /> },
    // Los enlaces de correo llegan a estas dos rutas a través de lib/authCallback.ts.
    { path: "confirmar-cuenta", element: <ConfirmAccountPage /> },
    { path: "restablecer-contrasena", element: <ResetPasswordPage /> },
    { path: "recuperar-contrasena", element: <ForgotPasswordPage /> },
    { path: "perfil", element: <ProfilePage /> },
    { path: "me-gustan", element: <FavoritesPage /> },
    {
      // Rutas administrativas: solo se renderizan si el servidor confirma
      // current_user_is_admin() para la sesión actual.
      element: <RequireAdmin />,
      children: [
        { path: "admin", element: <AdminDashboard /> },
        { path: "admin/producto/:id", element: <AdminProductDetail /> },
        { path: "admin/pedidos", element: <AdminOrders /> },
        { path: "admin/crear-producto", element: <AdminCreateProduct /> },
      ],
    },
    { path: "*", element: <NotFound /> },
    ],
},
]);