import { useDispatch, useSelector } from "react-redux"
import React, { useEffect } from "react"
import { clearUser, selectAuth, setUser } from "./lib/features/auth/authSlice"
import LoadingSpinner from "./components/LoadinSpinner"
import { useGetMeQuery } from "./lib/features/auth/authApi"
import type { User } from "./types"

interface AuthLoaderProps {
  children: React.ReactNode
}

const PUBLIC_LEGAL_PATHS = new Set(["/terms", "/privacy"]);

export default function AuthLoader({ children }: AuthLoaderProps) {
  const dispatch = useDispatch()
  const { isAuthChecked } = useSelector(selectAuth)
  const isLegalPage =
    typeof window !== "undefined" && PUBLIC_LEGAL_PATHS.has(window.location.pathname)

  const { data, isLoading, isError, isSuccess } = useGetMeQuery(undefined, {
    skip: isLegalPage,
    refetchOnMountOrArgChange: false,
    refetchOnFocus: false,
    refetchOnReconnect: false,
  })

  useEffect(() => {
    if (isLegalPage) {
      return
    }
    // Check errors first: on a failed refetch RTK Query keeps the last
    // successful data, which must not re-authenticate the user.
    if (isError) {
      dispatch(clearUser())
    } else if (data?.data) {
      dispatch(setUser(data.data as User))
    } else if (isSuccess) {
      dispatch(clearUser())
    }
  }, [data, dispatch, isError, isLegalPage, isSuccess])

  if (!isLegalPage && (isLoading || !isAuthChecked)) {
    return <LoadingSpinner />
  }

  return children
}
