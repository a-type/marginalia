import { m } from '#/paraglide/messages';
import type { DialogProps } from '@a-type/ui';
import {
  Box,
  Button,
  ColorModeToggle,
  Dialog,
  Field,
  Icon,
  Select,
} from '@a-type/ui';
import { useState } from 'react';
import { useWebSearchProvider } from '../../lib/useWebSearchProvider';
import { isWebSearchProviderId, webSearchProviders } from '../../lib/webSearch';
import { ShowHomeSettingToggle } from '../home/ShowHomeSettingToggle';
import { UpdateControls } from '../updates/UpdateControls';
import { TranslationManagerDialog } from './TranslationManagerDialog';

export interface SettingsDialogProps extends DialogProps {}

function WebSearchProviderSelect() {
  const [provider, setProvider] = useWebSearchProvider();
  return (
    <Field>
      <Field.Label>{m.top_good_macaw_ask()}</Field.Label>
      <Field.Control
        render={
          <Select
            items={Object.entries(webSearchProviders).map(
              ([value, { label }]) => ({
                value,
                label,
              }),
            )}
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
        }
      />
      <Field.Description>{m.weak_moving_jannes_list()}</Field.Description>
    </Field>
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
            <Field>
              <Field.Label>{m.blue_any_dingo_tickle()}</Field.Label>
              <Field.Control render={<ColorModeToggle />} />
            </Field>
            <ShowHomeSettingToggle />
            <WebSearchProviderSelect />
            <Button onClick={() => setShowTranslations(true)}>
              <Icon name="book" />
              {m.translation_manage_stored()}
            </Button>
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
