import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
const Home = lazy(() => import('./pages/Home/Home'));
const Login = lazy(() => import('./pages/Login/Login'));
const ResetPassword = lazy(() => import('./pages/ResetPassword/ResetPassword'));
const Normas = lazy(() => import('./pages/Normas/Normas'));
const Admin = lazy(() => import('./pages/Admin/Admin'));
const Profesor = lazy(() => import('./pages/Profesor/Profesor'));
const Estudiante = lazy(() => import('./pages/Estudiante/Estudiante'));
const Acudiente = lazy(() => import('./pages/Acudiente/Acudiente'));
const PagoSimulado = lazy(() => import('./pages/Pagos/PagoSimulado'));
const PagoResultado = lazy(() => import('./pages/Pagos/PagoResultado'));

const Cargando = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="text-club-green text-lg font-semibold">Cargando...</div>
  </div>
);

function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-club-green text-lg font-semibold">Cargando...</div>
    </div>
  );
  
  if (!user) return <Navigate to="/login" replace />;
  
  // Verificar si el usuario tiene el rol permitido
  const userRol = user.rol || user.role; // Por si acaso
  if (allowedRoles && !allowedRoles.includes(userRol)) {
    return <Navigate to="/" replace />;
  }
  
  return children;
}

function App() {
  return (
    <div className="min-h-screen bg-stone-50">
      <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/restablecer-contrasena" element={<ResetPassword />} />
        <Route path="/normas" element={<Normas />} />
        
        <Route 
          path="/admin/*" 
          element={
            <ProtectedRoute allowedRoles={['administrador']}>
              <Admin />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/profesor/*" 
          element={
            <ProtectedRoute allowedRoles={['profesor']}>
              <Profesor />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/estudiante/*" 
          element={
            <ProtectedRoute allowedRoles={['estudiante']}>
              <Estudiante />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/acudiente/*" 
          element={
            <ProtectedRoute allowedRoles={['acudiente']}>
              <Acudiente />
            </ProtectedRoute>
          } 
        />
        <Route
          path="/pago-simulado"
          element={
            <ProtectedRoute allowedRoles={['acudiente', 'administrador']}>
              <PagoSimulado />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pago/resultado"
          element={
            <ProtectedRoute allowedRoles={['acudiente', 'administrador']}>
              <PagoResultado />
            </ProtectedRoute>
          }
        />
      </Routes>
      </Suspense>
    </div>
  );
}

export default App;