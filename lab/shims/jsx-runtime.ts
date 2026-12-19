// eslint-disable-next-line @typescript-eslint/no-explicit-any
const R = (window as any).React;
export const Fragment = R.Fragment;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function jsx(type: any, props: any, key?: any) {
  const { children, ...rest } = props ?? {};
  if (key !== undefined) rest.key = key;
  return children === undefined
    ? R.createElement(type, rest)
    : Array.isArray(children)
      ? R.createElement(type, rest, ...children)
      : R.createElement(type, rest, children);
}
export const jsxs = jsx;
export const jsxDEV = jsx;
