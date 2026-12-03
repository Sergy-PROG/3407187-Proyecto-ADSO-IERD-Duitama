# Frontend — Escuela de Fútbol IERD Duitama

React + Vite + Tailwind. Ver el `README.md` de la raíz del proyecto (arranque con Docker, pagos, pruebas y CI).

```bash
cp .env.example .env     # VITE_API_URL=http://localhost:5000/api
npm install --legacy-peer-deps
npm run dev              # http://localhost:5173
npm run lint && npm run build
```

Estructura: `src/pages/<rol>` (Admin, Profesor, Estudiante, Acudiente, Pagos), `src/components/common`,
`src/services/api.js` (todas las llamadas al backend), `src/context/AuthContext.jsx`, `src/utils/fechas.js`.
Logo oficial en `public/`: `logo-ierd.png` (con placa blanca, sirve sobre cualquier fondo, es el que usa la aplicación), `logo-ierd-transparente.png` (solo para fondos claros y documentos) y `favicon.png` (la llama, ícono de la pestaña).
