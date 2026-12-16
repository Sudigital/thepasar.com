import { usePrivy } from '@privy-io/expo'
import { useMemo } from 'react'

import { createApi, type Api } from './api'

export function useApi(): Api {
  const { getAccessToken } = usePrivy()

  return useMemo(() => createApi(getAccessToken), [getAccessToken])
}
