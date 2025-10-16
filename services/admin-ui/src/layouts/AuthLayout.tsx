import { Outlet } from "react-router-dom";

const AuthLayout = () => {
  return (
    <div>
      {/* Add a sidebar or navbar here */}
      <main>
        <Outlet />
      </main>
    </div>
  );
};

export default AuthLayout;
