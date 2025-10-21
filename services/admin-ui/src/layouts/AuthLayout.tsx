import { Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

const AuthLayout = () => {
  const { user, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold text-neutral-900">
              {user?.organizations?.[0]?.name || 'My Organization'}
            </h1>
          </div>
          <button
            onClick={signOut}
            className="bg-primary hover:bg-primary-dark text-white font-bold py-2 px-4 rounded-lg"
          >
            Sign Out
          </button>
        </div>
      </header>
      <main className="py-10">
        <div className="max-w-7xl mx-auto sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AuthLayout;
