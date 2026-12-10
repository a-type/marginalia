import { m } from '#/paraglide/messages';
import { Field, ToggleGroup } from '@a-type/ui';
import { useShowHomeOnStartup } from './useShowHomeOnStartup';

export function ShowHomeSettingToggle() {
  const [showHomeOnStartup, setShowHomeOnStartup] = useShowHomeOnStartup();

  return (
    <Field>
      <Field.Label>{m.fit_factual_cow_coax()}</Field.Label>
      <Field.Control
        render={
          <ToggleGroup
            value={showHomeOnStartup ? ['show'] : ['hide']}
            onValueChange={([value]) => setShowHomeOnStartup(value === 'show')}
          >
            <ToggleGroup.Item value="show">
              {m.spicy_chunky_sawfish_skip()}
            </ToggleGroup.Item>
            <ToggleGroup.Item value="hide">
              {m.bald_full_hare_treasure()}
            </ToggleGroup.Item>
          </ToggleGroup>
        }
      />
      <Field.Description>{m.alert_strong_kangaroo_pause()}</Field.Description>
    </Field>
  );
}
