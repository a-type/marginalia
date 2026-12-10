import { Button, Icon, Tooltip } from '@a-type/ui';
import { useLocation } from '@tanstack/react-router';
import { m } from '../../paraglide/messages';
import cls from './HomeTab.module.css';
import { NavTab } from './NavTab';
import { useHomeSidebar } from './useHomeSidebar';

export function HomeTab() {
  const isHome = useLocation({
    select: (location) => location.pathname === '/',
  });
  const [expanded, setExpanded] = useHomeSidebar();

  return (
    <>
      <NavTab
        className={cls.link}
        data-sidebar-toggle={!isHome}
        tooltip={m.app_tab_home()}
        location="/"
        locationState={{ skipHomeRestore: true }}
        active={isHome}
        aria-label={m.app_tab_home()}
      >
        <Icon name="home" />
      </NavTab>
      {!isHome && (
        <Tooltip content={m.app_tab_home()}>
          <Button
            size="small"
            className={cls.toggle}
            aria-label={m.app_tab_home()}
            aria-expanded={expanded}
            aria-controls="home-sidebar"
            toggled={expanded}
            toggleMode="color"
            onClick={() => setExpanded(!expanded)}
          >
            <Icon name="home" />
          </Button>
        </Tooltip>
      )}
    </>
  );
}
