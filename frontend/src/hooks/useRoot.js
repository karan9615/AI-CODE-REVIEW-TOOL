import { useOutletContext } from "react-router-dom";

/** What the signed-in root gives every screen: { onLogout }. */
export const useRoot = () => useOutletContext();
