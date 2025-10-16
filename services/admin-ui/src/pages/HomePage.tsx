import { Link } from "react-router-dom";

const HomePage = () => {
  return (
    <div>
      <h1 className="text-3xl font-bold">Home Page</h1>
      <nav>
        <Link to="/sign-in">Sign In</Link>
        <Link to="/sign-up">Sign Up</Link>
      </nav>
    </div>
  );
};

export default HomePage;
