import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import UpdatePrompt from './components/common/UpdatePrompt';
import LoginForm from './components/auth/LoginForm';
import SignupForm from './components/auth/SignupForm';
import Dashboard from './components/dashboard/Dashboard';
import HabitDetailView from './components/habit/HabitDetailView';
import ArchiveView from './components/archive/ArchiveView';
import SettingsView from './components/settings/SettingsView';
import MobileHabits from './components/mobile/MobileHabits';
import ProgressView from './components/mobile/ProgressView';
import YouView from './components/mobile/YouView';
import ArchiveScreen from './components/mobile/ArchiveScreen';
import {
  UsernameScreen, TimezoneScreen, PasswordScreen, SecurityScreen, DeleteAccountScreen
} from './components/mobile/AccountScreens';
import { useIsMobile } from './hooks/useIsMobile';

// Phones (below 640px) get the phone screens; wider screens keep the
// desktop views. Each route picks one at render time.
function Pick({ mobile, desktop }) {
  return useIsMobile() ? mobile : desktop;
}

function HabitRoute() {
  const { id } = useParams();
  return <Pick mobile={<ProgressView key={id} detailId={Number(id)} />} desktop={<HabitDetailView />} />;
}

const toSettings = <Navigate to="/settings" replace />;

function App() {
  const routes = [
    ['/', <Pick mobile={<MobileHabits />} desktop={<Dashboard />} />],
    ['/progress', <ProgressView />],
    ['/habit/:id', <HabitRoute />],
    ['/archive', <Pick mobile={<ArchiveScreen />} desktop={<ArchiveView />} />],
    ['/settings', <Pick mobile={<Navigate to="/you" replace />} desktop={<SettingsView />} />],
    ['/you', <Pick mobile={<YouView />} desktop={toSettings} />],
    ['/you/username', <Pick mobile={<UsernameScreen />} desktop={toSettings} />],
    ['/you/timezone', <Pick mobile={<TimezoneScreen />} desktop={toSettings} />],
    ['/you/password', <Pick mobile={<PasswordScreen />} desktop={toSettings} />],
    ['/you/face-id', <Pick mobile={<SecurityScreen />} desktop={toSettings} />],
    ['/you/delete-account', <Pick mobile={<DeleteAccountScreen />} desktop={toSettings} />]
  ];

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/signup" element={<SignupForm />} />
          {routes.map(([path, element]) => (
            <Route key={path} path={path} element={<ProtectedRoute>{element}</ProtectedRoute>} />
          ))}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        <UpdatePrompt />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
