import { Home, User, ShoppingCart } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { cn } from "./ui/utils";

export default function BottomNav() {
const location = useLocation();
const { cart } = useApp();
// Solo afecta a la navegación visible; los permisos reales los aplica el servidor.
const { isAdmin } = useAuth();

const cartCount = cart.reduce((total, item) => total + item.quantity, 0);

const navItems = isAdmin
? [
    { name: "Inicio", icon: Home, path: "/admin" },
    { name: "Perfil", icon: User, path: "/perfil" },
    // El acceso al carrito nunca se oculta, tampoco con sesión de administrador.
    { name: "Carrito", icon: ShoppingCart, path: "/checkout" },
]
: [
    { name: "Inicio", icon: Home, path: "/" },
    { name: "Perfil", icon: User, path: "/perfil" },
    { name: "Carrito", icon: ShoppingCart, path: "/checkout" },
];

return (
    <nav
    aria-label="Navegación principal"
    className="fixed inset-x-2 z-[45] md:hidden"
    // Barra compacta (≈62 px) a 6 px del borde, más la zona segura del dispositivo.
    style={{ bottom: "calc(0.375rem + env(safe-area-inset-bottom))" }}
    >
    <div className="jm-glass flex items-stretch justify-around gap-1 rounded-[20px] !bg-white/90 p-1 shadow-jm-md">
        {navItems.map((item) => {
        const Icon = item.icon;
        const active = location.pathname === item.path;

        return (
            <Link
            key={item.name}
            to={item.path}
            aria-current={active ? "page" : undefined}
            className={cn(
                "flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-medium leading-none transition-colors duration-200",
                active ? "bg-jm-primary text-white shadow-jm-sm" : "text-jm-muted-strong hover:bg-jm-lavender-soft hover:text-jm-primary"
            )}
            >
            {item.name === "Carrito" ? (
                <span className="relative">
                    <Icon size={19} aria-hidden />

                    {cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-jm-vibrant-strong px-1 text-[10px] font-medium leading-none text-white shadow-jm-xs ring-2 ring-white tabular">
                        {cartCount}
                    </span>
                    )}
                </span>
                ) : (
                <Icon size={19} aria-hidden />
                )}
                {item.name}
            </Link>
        );
        })}
    </div>
    </nav>
);
}
