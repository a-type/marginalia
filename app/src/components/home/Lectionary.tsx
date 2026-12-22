import { m } from '#/paraglide/messages';
import { Box, Button, Heading, P, Select, TextLink } from '@a-type/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  formatLectionaryDate,
  lectionaryTraditions,
  type LectionaryReadingType,
} from '../../lib/lectionary';
import { lectionaryReadingsQueryOptions } from '../../queries/lectionary';
import { LectionaryDatePicker } from './LectionaryDatePicker';
import { retryQuery } from '../showActionError';
import { LectionaryReadings } from './LectionaryReadings';

export function Lectionary({
  readingTypes = ['daily', 'red_letter', 'sunday'],
}: {
  readingTypes?: readonly LectionaryReadingType[];
}) {
  const [date, setDate] = useState(() => new Date());
  const [selectedTradition, setSelectedTradition] = useState('rcl');
  const tradition =
    lectionaryTraditions.find((item) => item.id === selectedTradition) ??
    lectionaryTraditions[0];
  const readings = useQuery(
    lectionaryReadingsQueryOptions(formatLectionaryDate(date), tradition.id),
  );

  return (
    <Box p col gap="lg" overflow="auto-y">
      <Heading className="sr-only" render={<h1 />}>
        {m.lectionary_title()}
      </Heading>
      <Box gap wrap items="center">
        <Select
          value={tradition.id}
          onValueChange={(value) => {
            if (value) setSelectedTradition(value);
          }}
          itemToStringLabel={(id) =>
            removeParenthetical(
              lectionaryTraditions.find((item) => item.id === id)?.name ?? id,
            )
          }
        >
          <Select.Trigger size="small" aria-label={m.lectionary_tradition()}>
            <span>{removeParenthetical(tradition.name)}</span>
            <Select.Icon />
          </Select.Trigger>
          <Select.Content>
            {lectionaryTraditions.map((item) => (
              <Select.Item key={item.id} value={item.id}>
                {item.name}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
        <LectionaryDatePicker value={date} onChange={setDate} />
        <TextLink
          emphasis="ambient"
          dim
          className="@mode-dense"
          href="https://www.lectserve.com/html/about"
        >
          {m.lectionary_attribution()}
        </TextLink>
      </Box>
      {readings.isPending ? (
        <P role="status">{m.lectionary_loading()}</P>
      ) : readings.isError ? (
        <Box col gap role="alert">
          <P>{m.lectionary_error()}</P>
          <Button
            onClick={() => retryQuery(readings.refetch, m.lectionary_error())}
          >
            {m.lectionary_retry()}
          </Button>
        </Box>
      ) : (
        <LectionaryReadings day={readings.data} readingTypes={readingTypes} />
      )}
    </Box>
  );
}

function removeParenthetical(name: string) {
  return name.replace(/\s*\(.*?\)\s*/g, '').trim();
}
