import { m } from '#/paraglide/messages';
import type { DialogProps } from '@a-type/ui';
import { Box, Button, ColorModeToggle, Dialog, Icon, Select } from '@a-type/ui';
import { useState } from 'react';
import { TouchDiagnosticsControls } from '../diagnostics/TouchDiagnosticsControls';
import { useWebSearchProvider } from '../../lib/useWebSearchProvider';
import { isWebSearchProviderId, webSearchProviders } from '../../lib/webSearch';
import { UpdateControls } from '../updates/UpdateControls';
import { TranslationManagerDialog } from './TranslationManagerDialog';

export interface SettingsDialogProps extends DialogProps {}

function WebSearchProviderSelect() {
  const [provider, setProvider] = useWebSearchProvider();
  return (
    <Select
      items={Object.entries(webSearchProviders).map(([value, { label }]) => ({
        value,
        label,
      }))}
      value={provider}
      onValueChange={(value) => {
        if (isWebSearchProviderId(value)) setProvider(value);
      }}
    >
      <Select.Trigger aria-label={m.web_search_provider_label()}>
        {webSearchProviders[provider].label}
        <Select.Icon />
      </Select.Trigger>
      <Select.Content>
        {Object.entries(webSearchProviders).map(([id, { label }]) => (
          <Select.Item key={id} value={id}>
            {label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
}

export function SettingsDialog(props: SettingsDialogProps) {
  const [showTranslations, setShowTranslations] = useState(false);
  return (
    <>
      <Dialog {...props}>
        <Dialog.Content>
          <Dialog.Title>{m.elegant_watery_oryx_radiate()}</Dialog.Title>
          <Box col gap>
            <ColorModeToggle />
            <WebSearchProviderSelect />
            <Button onClick={() => setShowTranslations(true)}>
              <Icon name="book" />
              {m.translation_manage_stored()}
            </Button>
            <TouchDiagnosticsControls />
            <UpdateControls />
          </Box>
        </Dialog.Content>
      </Dialog>
      <TranslationManagerDialog
        open={showTranslations}
        onOpenChange={setShowTranslations}
      />
    </>
  );
}
