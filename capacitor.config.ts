import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.whatscrm.executive',
  appName: 'Staff Crm',
  webDir: 'dist',
  // The app loads from http://localhost: the Business Admin login server allows that origin, not https://localhost.
  server: { androidScheme: 'http' },
  // The icon of notifications the app posts itself; pushed ones take theirs from AndroidManifest.xml.
  plugins: { LocalNotifications: { smallIcon: 'ic_stat_staffcrm', iconColor: '#6A3DE8' } },
}

export default config
