import { useContext } from "react";
import { AuthContext } from "./auth-store";

export function useAuth() {
  return useContext(AuthContext);
}
