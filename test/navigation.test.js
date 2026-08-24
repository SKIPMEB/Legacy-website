import test from 'node:test';
import assert from 'node:assert/strict';
import { isNavItemActive } from '../client/src/lib/navigation.js';
import { isNavItemActive as isNestedNavItemActive } from '../legacy-portal-v4/client/src/lib/navigation.js';

const adminPanel = { href: '/admin', exact: true };
const otherAdminRoutes = [
  '/admin/dev-tickets',
  '/admin/dev-todo',
  '/admin/dev-changelog',
  '/admin/dev-notes',
  '/admin/dev-live-map',
  '/admin/dev-backups',
  '/admin/dev-audit-log',
  '/admin/dev-system-status',
  '/admin/applications',
  '/admin/tickets',
  '/admin/content',
  '/admin/announcements',
  '/admin/staff-activity',
  '/admin/ip-bans',
  '/admin/two-factor'
];

for (const [name, matcher] of [
  ['main portal', isNavItemActive],
  ['nested portal copy', isNestedNavItemActive]
]) {
  test(`${name}: Adminpanel is active only on /admin`, () => {
    assert.equal(matcher('/admin', adminPanel), true);

    for (const path of otherAdminRoutes) {
      assert.equal(matcher(path, adminPanel), false, `${path} must not activate Adminpanel`);
    }
  });

  test(`${name}: the current dev link remains active`, () => {
    const devTodo = { href: '/admin/dev-todo' };

    assert.equal(matcher('/admin/dev-todo', devTodo), true);
    assert.equal(matcher('/admin/dev-notes', devTodo), false);
  });
}
