import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'

export const isNative = Capacitor.isNativePlatform()

/** Open bottom sheets, newest last, so the Android back button closes the top one first. */
const sheetStack: Array<() => void> = []

export function pushSheet(close: () => void) {
  sheetStack.push(close)
  return () => {
    const i = sheetStack.lastIndexOf(close)
    if (i >= 0) sheetStack.splice(i, 1)
  }
}

export function setupNative() {
  if (!isNative) return

  App.addListener('backButton', ({ canGoBack }) => {
    const close = sheetStack[sheetStack.length - 1]
    if (close) close()
    else if (canGoBack) window.history.back()
    else App.exitApp()
  })

  const dark = window.matchMedia('(prefers-color-scheme: dark)')
  const paint = () => {
    StatusBar.setStyle({ style: dark.matches ? Style.Dark : Style.Light }).catch(() => {})
    StatusBar.setBackgroundColor({ color: dark.matches ? '#17121a' : '#fff8f6' }).catch(() => {})
  }
  paint()
  dark.addEventListener('change', paint)
}
