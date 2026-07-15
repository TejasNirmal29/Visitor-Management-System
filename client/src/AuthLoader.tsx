import { useDispatch, useSelector } from "react-redux"
import React, { useEffect, useState } from "react"
import { clearUser, selectUser, setUser } from "./lib/features/auth/authSlice"
import LoadingSpinner from "./components/LoadinSpinner"
import { useGetMeQuery } from "./lib/features/auth/authApi"
import { DEMO_STORAGE_KEY, mapBackendUserForFrontend } from "./data/demoSaaS"
import type { User } from "./types"

interface AuthLoaderProps {
  children: React.ReactNode
}

function readDemoUser(): User | null {
  try {
    const raw = sessionStorage.getItem(DEMO_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as User
  } catch {
    return null
  }
}

export default function AuthLoader({ children }: AuthLoaderProps) {
  const dispatch = useDispatch()
  const user = useSelector(selectUser)
  const [demoBootstrapped, setDemoBootstrapped] = useState(false)

  useEffect(() => {
    const demo = readDemoUser()
    if (demo) {
      dispatch(setUser(demo))
    }
    setDemoBootstrapped(true)
  }, [dispatch])

  const isDemo = !!sessionStorage.getItem(DEMO_STORAGE_KEY)

  const { data, isLoading } = useGetMeQuery(undefined, {
    skip: !!user || isDemo || !demoBootstrapped,
    refetchOnMountOrArgChange: false,
    refetchOnFocus: false,
    refetchOnReconnect: false,
  })

  useEffect(() => {
    if (!demoBootstrapped) return
    if (sessionStorage.getItem(DEMO_STORAGE_KEY)) return

    if (data?.data) {
      dispatch(setUser(mapBackendUserForFrontend(data.data) as User))
    } else if (!isLoading) {
      dispatch(clearUser())
    }
  }, [data, dispatch, isLoading, demoBootstrapped])

  if ((!demoBootstrapped || (isLoading && !user)) && !isDemo) {
    return <LoadingSpinner />
  }

  return children
}
