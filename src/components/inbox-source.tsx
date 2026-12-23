import { SourceMessage } from './source-message';

import type { CandidateDetail } from '@/db/repositories/captures';
import { formatClock, formatDayLabel } from '@/domain/period';
import { messageSpans, sourceAppName } from '@/domain/txn-detect';

/** "Finly read this SMS", in the words for where the message came from. */
function readTitle(source: string, packageName: string | null): string {
  const app = sourceAppName(source, packageName);
  if (source === 'paste' || source === 'share') return `Finly read this ${app.toLowerCase()} message`;
  return app === 'SMS' ? 'Finly read this SMS' : `Finly read this ${app} notification`;
}

/** The message at the top of a review, with what was read picked out. */
export function InboxSource({ candidate }: { candidate: CandidateDetail }) {
  return (
    <SourceMessage
      text={candidate.sourceText}
      title={readTitle(candidate.source, candidate.packageName)}
      date={`${formatDayLabel(candidate.receivedAt)}, ${formatClock(candidate.receivedAt)}`}
      from={candidate.sender ?? candidate.title}
      /* Offsets must be into the string that is shown, which is the trimmed body. */
      spans={messageSpans(candidate.body.trim(), candidate)}
    />
  );
}
