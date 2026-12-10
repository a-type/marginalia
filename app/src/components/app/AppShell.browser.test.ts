import '@a-type/ui/main.css';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { HomeContent } from '../home/HomeContent';
import { AppShell } from './AppShell';

vi.mock('../auth/UserMenu', () => ({ UserMenu: () => null }));
vi.mock('../home/HomeContent', () => ({
  HomeContent: () => createElement('p', null, 'Home content'),
}));
vi.mock('../bible/useTranslationManifest', () => ({
  useTranslationManifest: () => ({ data: undefined }),
}));

it('toggles and persists the desktop Home sidebar without changing mobile Home navigation', async () => {
  const key = 'margins:home-sidebar-expanded';
  const stored = localStorage.getItem(key);
  localStorage.removeItem(key);
  const rootRoute = createRootRoute();
  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => createElement(AppShell, null, createElement(HomeContent)),
  });
  const searchRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/search',
    component: () => createElement(AppShell, null, 'Search content'),
  });
  const otherRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/about',
    component: () => createElement(AppShell, null, 'Other tab content'),
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([homeRoute, searchRoute, otherRoute]),
    history: createMemoryHistory({ initialEntries: ['/search'] }),
  });
  vi.spyOn(router, 'startViewTransition').mockImplementation((update) =>
    update(),
  );
  await router.load();
  const container = document.createElement('div');
  document.body.append(container);
  let root = createRoot(container);
  const render = () =>
    flushSync(() => root.render(createElement(RouterProvider, { router })));
  await page.viewport(1440, 900);
  render();
  const sidebar = () =>
    page.elementLocator(container.querySelector<HTMLElement>('#home-sidebar')!);
  const toggle = () =>
    page.elementLocator(
      container.querySelector<HTMLButtonElement>('button[aria-label="Home"]')!,
    );
  const homeLink = () =>
    page.elementLocator(
      container.querySelector<HTMLAnchorElement>('a[href="/"]')!,
    );
  try {
    await expect.element(sidebar()).toBeVisible();
    await expect.element(toggle()).toHaveAttribute('aria-expanded', 'true');
    await expect.element(homeLink()).not.toBeVisible();
    const main = container.querySelector('main')!;
    const sidebarElement = container.querySelector('aside')!;
    expect(sidebarElement.getBoundingClientRect().right).toBeLessThan(
      main.getBoundingClientRect().left,
    );
    const expandedWidth = main.getBoundingClientRect().width;

    await toggle().click();
    await expect.element(sidebar()).not.toBeVisible();
    await expect.element(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(router.state.location.pathname).toBe('/search');
    expect(localStorage.getItem(key)).toBe('false');
    expect(main.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      expandedWidth,
    );

    root.unmount();
    root = createRoot(container);
    render();
    await expect.element(sidebar()).not.toBeVisible();
    await expect.element(toggle()).toHaveAttribute('aria-expanded', 'false');
    router.history.push('/about');
    await expect.element(page.getByText('Other tab content')).toBeVisible();
    await expect.element(sidebar()).not.toBeVisible();
    await toggle().click();
    await expect.element(sidebar()).toBeVisible();
    expect(router.state.location.pathname).toBe('/about');
    expect(localStorage.getItem(key)).toBe('true');

    await page.viewport(1199, 900);
    await expect.element(sidebar()).not.toBeVisible();
    await expect.element(toggle()).not.toBeVisible();
    await expect.element(homeLink()).toBeVisible();
    await page.viewport(1200, 900);
    await expect.element(sidebar()).toBeVisible();
    await expect.element(toggle()).toBeVisible();
    await expect.element(homeLink()).not.toBeVisible();

    await page.viewport(390, 844);
    await expect.element(sidebar()).not.toBeVisible();
    await homeLink().click();
    await expect.poll(() => router.state.location.pathname).toBe('/');
    expect(router.state.location.state.skipHomeRestore).toBe(true);
    await expect.element(page.getByText('Home content')).toBeVisible();

    await page.viewport(1440, 900);
    expect(container.querySelector('#home-sidebar')).toBeNull();
    await expect.element(homeLink()).toBeVisible();
    expect(container.querySelector('button[aria-label="Home"]')).toBeNull();
    expect(container.querySelector('main')?.textContent).toBe('Home content');
    router.history.push('/search');
    await expect
      .poll(() => container.querySelector('#home-sidebar'))
      .not.toBeNull();
    await expect.element(sidebar()).toBeVisible();
  } finally {
    root.unmount();
    container.remove();
    vi.restoreAllMocks();
    if (stored === null) localStorage.removeItem(key);
    else localStorage.setItem(key, stored);
    await page.viewport(1280, 720);
  }
});
