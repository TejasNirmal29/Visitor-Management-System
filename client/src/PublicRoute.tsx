import { Navigate, Outlet } from "react-router-dom"
import { useSelector } from "react-redux"
import { selectAuth, selectUser } from "./lib/features/auth/authSlice"
import LoadingSpinner from "./components/LoadinSpinner";
import { homePathForRole } from "./contants";


export default function PublicRoute() {
  const { isAuthChecked } = useSelector(selectAuth);
  const user = useSelector(selectUser)
  if (!isAuthChecked) {
    return <LoadingSpinner />
  }

  if (user) {
    return <Navigate to={homePathForRole(user.role)} replace />
  }

  return <Outlet />
}
