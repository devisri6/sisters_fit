import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.sistersfit.app',
  appName: 'SistersFit',
  webDir: 'dist',
  android: {
    backgroundColor: '#fff8f6',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_heart',
      iconColor: '#e8577a',
    },
  },
}

export default config
