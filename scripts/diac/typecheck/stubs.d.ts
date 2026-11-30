// Minimal stand-ins for the app's environment, to typecheck app/src/lib/tashkeel alone.
declare module 'react-native' {
  export const Platform: { OS: 'web' | 'ios' | 'android' | 'windows' | 'macos' };
}
declare const process: { env: Record<string, string | undefined> };
