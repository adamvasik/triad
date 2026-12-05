import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { TriadLogo } from "../components/TriadLogo";

const AuthLayout = () => {
  const { user, signOut } = useAuth();

  return (
    <div className="min-h-dvh flex flex-col bg-neutral-50">
      <header className="bg-white shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto py-3.5 sm:py-4 px-4 sm:px-6 lg:px-8 flex justify-between items-center gap-3">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <Link to="/" aria-label="Triad Home" className="shrink-0">
              <TriadLogo size="sm" />
            </Link>
            <span className="h-5 w-px bg-neutral-200 shrink-0" aria-hidden="true" />
            <h1 className="text-base sm:text-xl font-bold text-neutral-900 truncate">
              {user?.organizations?.[0]?.name || 'My Organization'}
            </h1>
          </div>
          <button
            onClick={signOut}
            className="bg-primary hover:bg-primary-dark text-white text-sm font-bold py-2 px-3 sm:px-4 rounded-lg shrink-0 whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
      </header>
      <main className="flex-1 py-6 sm:py-10 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
        <div className="max-w-7xl w-full mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AuthLayout;
