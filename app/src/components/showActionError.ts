import { toast } from '@a-type/ui';
import { AppError } from '../lib/error';

export function showActionError(error: unknown) {
  toast.error(AppError.wrap(error).message);
}

export async function retryQuery(
  refetch: () => Promise<{ isError: boolean }>,
  message: string,
) {
  const result = await refetch();
  if (result.isError) toast.error(message);
}
