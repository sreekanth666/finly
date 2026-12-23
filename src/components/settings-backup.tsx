import { useState } from 'react';

import { setSetting } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import { decideExport, type ExportKind } from '@/domain/export-status';
import { buildBackup } from '@/features/data-transfer/backup';
import { buildExpensesCsv } from '@/features/data-transfer/csv-export';
import { shareText, stampedName } from '@/features/data-transfer/files';

/**
 * The two exports, shared by the Backup screen and the card on Settings so a
 * backup means the same thing from either: only the full JSON one moves the
 * "last backed up" stamp (see `decideExport`).
 */
export function useExports() {
  const [notice, setNotice] = useState<string | null>(null);

  const finish = (kind: ExportKind, result: Awaited<ReturnType<typeof shareText>>) => {
    const decision = decideExport(kind, result);
    if (decision.recordTimestamp) setSetting('last_export_at', String(Date.now()));
    setNotice(decision.notice);
  };

  const backup = useAction(async () => {
    finish(
      'json',
      await shareText(
        stampedName('finly-backup', 'json'),
        JSON.stringify(buildBackup(), null, 2),
        'application/json',
      ),
    );
  });

  const csv = useAction(async () => {
    finish(
      'csv',
      await shareText(stampedName('finly-expenses', 'csv'), buildExpensesCsv(), 'text/csv'),
    );
  });

  return { backup, csv, notice, setNotice };
}
