export function isNavItemActive(path, item) {
  return path === item.href || (!item.exact && path.startsWith(`${item.href}/`));
}
