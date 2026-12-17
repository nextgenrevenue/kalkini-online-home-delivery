import { useEffect, useState } from 'react';
import { observeAuthAndProfile } from './services/authService.js';
import CustomerPage from './pages/CustomerPage.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';

export default function App() {
  const [route, setRoute] = useState(window.location.hash === '#/admin' ? 'admin' : 'customer');
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const unsub = observeAuthAndProfile((user, profile) => {
      setCurrentUser(user);
      setUserProfile(profile);
      setAuthChecked(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const onHash = () => {
      setRoute(window.location.hash === '#/admin' ? 'admin' : 'customer');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const goAdmin = () => {
    window.location.hash = '#/admin';
    setRoute('admin');
  };

  const goCustomer = () => {
    window.location.hash = '#/';
    setRoute('customer');
  };

  if (route === 'admin') {
    return (
      <AdminDashboard
        currentUser={currentUser}
        userProfile={userProfile}
        authChecked={authChecked}
        onBackToCustomer={goCustomer}
      />
    );
  }

  return (
    <CustomerPage
      currentUser={currentUser}
      userProfile={userProfile}
      onOpenAdmin={goAdmin}
    />
  );
}
