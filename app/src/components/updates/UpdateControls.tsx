import { m } from '#/paraglide/messages';
import { Box, Button, Text, toast } from '@a-type/ui';
import { useMutation } from '@tanstack/react-query';
import { checkForUpdate, updateApp, useIsUpdateAvailable } from './updateState';

export function UpdateControls() {
  const updateAvailable = useIsUpdateAvailable();
  const check = useMutation({
    mutationFn: checkForUpdate,
    networkMode: 'always',
    onError: (error) => {
      console.error('Service worker update check failed', error);
      toast.error(m.updates_check_error());
    },
  });
  const install = useMutation({
    mutationFn: () => updateApp(true),
    networkMode: 'always',
    onError: (error) => {
      console.error('Service worker update failed', error);
      toast.error(m.updates_install_error());
    },
  });

  return (
    <Box col gap="sm">
      <Box gap wrap>
        <Button
          loading={check.isPending}
          disabled={install.isPending}
          onClick={() => check.mutate()}
        >
          {m.updates_check()}
        </Button>
        {updateAvailable && (
          <Button
            emphasis="primary"
            loading={install.isPending}
            onClick={() => install.mutate()}
          >
            {m.updates_install()}
          </Button>
        )}
      </Box>
      <div role="status">
        {check.isSuccess && !updateAvailable && (
          <Text>{m.updates_checked()}</Text>
        )}
      </div>
    </Box>
  );
}
