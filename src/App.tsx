import { useState } from 'react';
import { useAuth } from './hooks/useAuth';
import Setup from './components/Setup';
import Login from './components/Login';

export default function App() {
  const auth = useAuth();
  // Track setup completion locally so re-renders after onComplete work correctly
  const [setupDone, setSetupDone] = useState(() => auth.isSetupComplete());

  if (!setupDone) {
    return <Setup onComplete={() => setSetupDone(true)} />;
  }

  if (auth.status !== 'authenticated') {
    return <Login auth={auth} />;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
      <div>Vault loaded!</div>
    </div>
  );
}
