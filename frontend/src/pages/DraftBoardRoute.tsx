import { useParams } from 'react-router-dom';
import { findArchivedDraft } from '../data/draftHistory';
import { ArchivedDraftBoardPage } from './ArchivedDraftBoardPage';
import { DraftBoardPage } from './DraftBoardPage';

/**
 * /draftboard shows the current season live. /draftboard/:season shows an
 * archived season, or the live board with a notice when that season isn't
 * archived (for example the current season's own year).
 */
export default function DraftBoardRoute() {
  const { season } = useParams<{ season?: string }>();
  const archived = season ? findArchivedDraft(season) : undefined;
  return archived ? (
    <ArchivedDraftBoardPage archived={archived} />
  ) : (
    <DraftBoardPage requestedSeason={season} />
  );
}
