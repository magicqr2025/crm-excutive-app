import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.whatscrm.executive',
  appName: 'Staff Crm',
  webDir: 'dist',
  // The app loads from http://localhost: the Business Admin login server allows that origin, not https://localhost.
  server: { androidScheme: 'http' },
}

export default config
