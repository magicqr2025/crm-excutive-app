/** Whether there is an earlier page of this app to step back to (false on a freshly opened address). */
export const canGoBack = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
