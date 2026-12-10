import { Box, useThemedTitleBar } from '@a-type/ui';
import { useLocation } from '@tanstack/react-router';

import { UserMenu } from '../auth/UserMenu';
import { HomeContent } from '../home/HomeContent';
import { m } from '../../paraglide/messages';
import { AppNavigation } from './AppNavigation';
import cls from './AppShell.module.css';
import { useHomeSidebar } from './useHomeSidebar';

export function AppShell({ children }: { children?: React.ReactNode }) {
  useThemedTitleBar('--m-tint-paper');
  const isHome = useLocation({
    select: (location) => location.pathname === '/',
  });
  const [expanded] = useHomeSidebar();
  const showHomeSidebar = !isHome && expanded;
  return (
    <div className={cls.root} data-home-sidebar={showHomeSidebar}>
      <header className={cls.header}>
        <AppNavigation />
        <UserMenu className={cls.userMenu} />
      </header>
      <div className={cls.panel}>
        {!isHome && (
          <Box
            render={<aside />}
            id="home-sidebar"
            aria-label={m.app_tab_home()}
            className={cls.sidebar}
            hidden={!expanded}
            surface="ambient"
            elevated="md"
            border
            col
            overflow="clip"
          >
            {expanded && <HomeContent scrollRestorationId="home-sidebar" />}
          </Box>
        )}
        <Box
          render={<main />}
          className={cls.main}
          surface="ambient"
          elevated="md"
          border
          full
          col
          overflow="clip"
        >
          {children}
        </Box>
      </div>
    </div>
  );
}
