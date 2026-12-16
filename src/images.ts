declare global {
  interface Window {
    fieldworkImages?: Record<string, string>
  }
}
export function imageUrl(name: string) {
  return window.fieldworkImages?.[name] || '/' + name
}
