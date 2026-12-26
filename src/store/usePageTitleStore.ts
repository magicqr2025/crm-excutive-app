import { useLayoutEffect } from 'react'
import { create } from 'zustand'

/** The current page's name, shown in the app's top header. */
export const usePageTitleStore = create<{ title: string | null }>(() => ({ title: null }))

export function useHeaderTitle(title: string) {
  useLayoutEffect(() => {
    usePageTitleStore.setState({ title })
    return () => usePageTitleStore.setState({ title: null })
  }, [title])
}
