import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import Dashboard from './components/Dashboard';
import Auth from './components/Auth';

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Vérifier si un utilisateur est déjà connecté au lancement
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    // Écouter les changements (connexion, déconnexion)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    // Nettoyage de l'abonnement quand le composant est démonté
    return () => subscription.unsubscribe();
  }, []);

  // Affichage pendant le chargement initial
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-emerald-600 font-medium">Chargement...</div>
      </div>
    );
  }

  // Si une session existe, on affiche le Dashboard, sinon l'écran de connexion (Auth)
  return (
    <>
      {session ? <Dashboard /> : <Auth />}
    </>
  );
}