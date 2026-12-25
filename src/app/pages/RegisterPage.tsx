import { Link } from 'react-router-dom';

/**
 * El registro público aún NO está habilitado.
 *
 * El formulario anterior creaba un usuario ficticio solo en el navegador (sin
 * cuenta real). Se sustituye por este aviso hasta implementar el registro con
 * Supabase Auth (signUp + confirmación por correo), que requiere decisiones y
 * configuración pendientes: activar el proveedor de registro y configurar SMTP.
 */
export function RegisterPage() {
  return (
    <div className="min-h-[calc(100vh-120px)] bg-[#f5f5f7] flex items-start justify-center px-4 pt-6 pb-16">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-lg shadow-lg p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#5b4c9f] to-[#1a1f3a] flex items-center justify-center mx-auto mb-4">
            <span className="text-white font-bold text-2xl">JM</span>
          </div>
          <h1 className="text-2xl font-bold text-[#1a1f3a]">Crear Cuenta</h1>
          <p className="text-gray-600 mt-4">
            El registro de nuevas cuentas todavía no está disponible. Muy pronto podrás crear tu cuenta aquí.
          </p>
          <div className="mt-6 flex flex-col gap-2 text-sm">
            <Link to="/catalogo" className="text-[#5b4c9f] hover:underline font-medium">
              Ir al catálogo
            </Link>
            <Link to="/login" className="text-[#5b4c9f] hover:underline font-medium">
              ¿Ya tienes cuenta? Inicia sesión
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
