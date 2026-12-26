import { Outlet } from 'react-router-dom';
import { Header } from '../components/Header';
import { CartSidebar } from '../components/CartSidebar';
import { Footer } from '../components/Footer';
import BottomNav from '../components/BottomNav';
import { ScrollToTop } from '../components/ScrollToTop';

export function Root() {
  return (
    <>
      <ScrollToTop />
      <a
        href="#main-content"
        onClick={(e) => {
          // Con HashRouter el ancla cambiaría la ruta: se enfoca el contenido directamente.
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-jm-primary focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Saltar al contenido
      </a>
      <div className="min-h-screen bg-background flex flex-col w-full overflow-x-clip">
        <Header />
        <main id="main-content" tabIndex={-1} className="flex-1 w-full overflow-x-clip outline-none">
          <Outlet />
        </main>
        <Footer />
        <CartSidebar />
        <BottomNav />
      </div>
    </>
  );
}
