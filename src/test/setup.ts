import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Solo entorno de test: jsdom sustituye AbortSignal, y el Request nativo de Node
// (undici) rechaza ese AbortSignal "ajeno" cuando react-router navega. Se omite
// la señal al construir el Request. No afecta al código de la aplicación.
const NativeRequest = globalThis.Request;
class TestRequest extends NativeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    if (init?.signal) {
      const { signal: _ignored, ...rest } = init;
      super(input, rest);
    } else {
      super(input, init);
    }
  }
}
globalThis.Request = TestRequest as typeof Request;

// jsdom no implementa URL.createObjectURL (vistas previas de imágenes).
if (typeof URL.createObjectURL !== 'function') {
  let n = 0;
  URL.createObjectURL = () => `blob:test/${++n}`;
  URL.revokeObjectURL = () => {};
}

// jsdom no tiene canvas ni carga imágenes: el optimizador usa un motor simulado y la
// comprobación de imágenes subidas se da por buena. La conversión real se prueba en Chromium.
// Solo el registro (sin imports): importar imageOptimizer aquí cargaría el cliente real de
// Supabase antes de los vi.mock de cada test.
import { setImageEngine, setPublicImageVerifier } from '../lib/optimizedImageRegistry';
import { createFakeImageEngine } from './fakeImageEngine';
import { beforeEach } from 'vitest';
beforeEach(() => {
  setImageEngine(createFakeImageEngine());
  setPublicImageVerifier(async () => true);
});
