import { RouterProvider } from "react-router-dom";
import { router } from "./routes";
import { AuthProvider } from "./context/AuthContext";
import { AppProvider } from "./context/AppContext";
import { AccountFavoritesProvider } from "./context/FavoritesContext";
import { ExchangeRateProvider } from "./context/ExchangeRateContext";
import { Toaster } from "./components/ui/sonner";

export default function App() {
  return (
    <AuthProvider>
      <ExchangeRateProvider>
        <AppProvider>
          <AccountFavoritesProvider>
            <RouterProvider router={router} />
            <Toaster />
          </AccountFavoritesProvider>
        </AppProvider>
      </ExchangeRateProvider>
    </AuthProvider>
  );
}
