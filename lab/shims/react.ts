/** The published lab loads React 18 from a CDN (UMD globals); these shims map imports onto it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const R = (window as any).React;
export const {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  memo,
  StrictMode,
  Fragment,
  createElement,
} = R;
export default R;
