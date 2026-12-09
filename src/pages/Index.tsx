import { Navigate } from "react-router-dom";
import { isPasswordLinkLanding } from "@/lib/authLinks";

const Index = () => {
  const { search, hash } = window.location;
  if (isPasswordLinkLanding(search, hash)) {
    return <Navigate to={{ pathname: "/reset-password", search, hash }} replace />;
  }
  return <Navigate to="/login" replace />;
};

export default Index;
