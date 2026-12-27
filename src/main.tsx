import React from "react";
import ReactDOM from "react-dom/client";
import { captureAuthCallback } from "./lib/authCallback";
import { readSupabaseConfig } from "./lib/supabaseConfig";
import "./styles/index.css";

const root = ReactDOM.createRoot(document.getElementById("root")!);
const config = readSupabaseConfig(import.meta.env);

if (!config.ok) {
  // Sin configuración válida no se carga la app (evita una pantalla en blanco
  // y cualquier llamada a Supabase con valores incorrectos).
  root.render(
    <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 560, margin: "4rem auto", padding: "0 1rem" }}>
      <h1 style={{ fontSize: "1.25rem", fontWeight: 700 }}>Configuración incompleta</h1>
      <p style={{ marginTop: "0.75rem" }}>{config.error}</p>
      <p style={{ marginTop: "0.75rem", color: "#555" }}>
        Crea un archivo <code>.env.local</code> a partir de <code>.env.example</code> y reinicia el servidor de desarrollo.
      </p>
    </div>
  );
} else {
  // Antes de cargar la app: el router y el cliente de Supabase leen la URL al crearse.
  captureAuthCallback();
  import("./app/App").then(({ default: App }) => {
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  });
}
